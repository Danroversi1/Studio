import type { supabaseServer } from "../supabase/server";
import { bound, isTracked } from "../sim/rules";
import type { CastRow } from "./cast-review";
import { concernsAt, type PerformanceEntry } from "./concerns";

type Start = { character_id: string; start_stress: number; start_happiness: number };
type Change = { character_id: string; day: number; d_stress: number; d_happiness: number };
type Entry = PerformanceEntry & { character_id: string };
export type CastContext = Pick<CastRow, "character" | "name" | "stress" | "happiness"> & {
  previous: { stress: number; happiness: number } | null;
  concerns: { kind: "Fear" | "Aspiration"; title: string; intensity: number }[];
};

// The cast already carries current scores. Only reconstruct the previous day's close.
export function castContext(
  rows: CastRow[],
  day: number,
  entries: Entry[],
  starts: Start[],
  changes: Change[],
): CastContext[] {
  return rows
    .filter((r) => isTracked(r.role))
    .map(({ character, name, stress, happiness }) => {
      const start = starts.find((s) => s.character_id === character);
      let s = start?.start_stress ?? 0,
        h = start?.start_happiness ?? 0;
      for (const change of changes) {
        if (change.character_id !== character || change.day >= day) continue;
        s += change.d_stress;
        h += change.d_happiness;
      }
      const previous = day === 1 ? null : { stress: bound(s), happiness: bound(h) };
      const concerns = concernsAt(
        entries.filter((e) => e.character_id === character),
        day,
      )
        .filter((c) => !c.resolved && c.intensity > 0)
        .map(({ root, intensity }) => {
          if (!root.kind || !root.title) throw Error("Incomplete concern");
          return { kind: root.kind, title: root.title, intensity };
        });
      return { character, name, stress, happiness, previous, concerns };
    });
}

async function pages<T>(
  load: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
) {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await load(rows.length, rows.length + 499);
    if (error || !data) throw Error("Cast history unavailable");
    rows.push(...data);
    if (data.length < 500) return rows;
  }
}

// Called after emotion_cast authorizes the director, with the same signed-in client.
export async function readCastContext(
  db: Awaited<ReturnType<typeof supabaseServer>>,
  project: string,
  day: number,
  rows: CastRow[],
): Promise<CastContext[]> {
  const ids = rows.filter((r) => isTracked(r.role)).map((r) => r.character);
  if (!ids.length) return [];
  const [entries, starts, changes] = await Promise.all([
    pages<Entry>((from, to) =>
      db
        .from("character_concerns")
        .select("character_id,id,root_id,seq,day,action,intensity,kind,title,fade,use_in_room,withdrawn_at")
        .eq("project_id", project)
        .in("character_id", ids)
        .lte("day", day)
        .is("withdrawn_at", null)
        .order("seq")
        .range(from, to),
    ),
    day === 1
      ? []
      : pages<Start>((from, to) =>
          db
            .from("sim_char_states")
            .select("character_id,start_stress,start_happiness")
            .eq("project_id", project)
            .in("character_id", ids)
            .order("character_id")
            .range(from, to),
        ),
    day === 1
      ? []
      : pages<Change>((from, to) =>
          db
            .from("sim_state_changes")
            .select("character_id,day,d_stress,d_happiness")
            .eq("project_id", project)
            .in("character_id", ids)
            .lt("day", day)
            .order("day")
            .order("id")
            .range(from, to),
        ),
  ]);
  return castContext(rows, day, entries, starts, changes);
}
