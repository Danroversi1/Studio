import { roleOf } from "../characters/roles";
import { reachOf, realDateOf } from "../knowledge/timeline";
import type { Timeline } from "../knowledge/timeline-data";
import { isTracked } from "../sim/rules";
import type { supabaseService } from "../supabase/server";
import { worldCutoff } from "./backdrop";
import { readBackdrop } from "./backdrop-data";

type Db = ReturnType<typeof supabaseService>;
type Window = { anchor: string; day: number; through: string };

// The general timeline falls back to today for films without coverage. A mood
// requires a real anchor and the same open day as the proposal or reassessment.
export async function moodWindow(
  db: Db,
  project: string,
  settings: { clock_day: number; buffer_anchor: string | null } | null,
  day: number | undefined,
  timeline: Pick<Timeline, "anchor" | "worldDay">,
  now = new Date(),
): Promise<Window | null> {
  if (!settings || day !== timeline.worldDay || day !== settings.clock_day + 1) return null;
  try {
    let anchor = settings.buffer_anchor;
    if (!anchor) {
      const first = await db
        .from("bubble_snapshots")
        .select("run_date,entities!inner(project_id)")
        .eq("entities.project_id", project)
        .order("run_date")
        .limit(1)
        .maybeSingle();
      if (first.error || !first.data) return null;
      anchor = first.data.run_date;
    }
    if (!anchor || anchor !== timeline.anchor) return null;
    const through = worldCutoff(day, anchor, now);
    return through ? { anchor, day, through } : null;
  } catch {
    return null;
  }
}

// Reuse the cast comparison's dated observations, expiry, revision checks and
// published releases. Send only the public summary, never raw poll text.
export async function proposalSociety(db: Db, project: string, window: Window | null) {
  if (!window) return [];
  try {
    const frame = await readBackdrop(db, project, window.day);
    if (!frame || frame.through !== window.through) return [];
    return frame.signals
      .filter((s) => s.sources.length && (s.level || s.trend))
      .map(({ region, theme, level, trend }) => ({ region, theme, level, trend, through: frame.through }));
  } catch {
    // An unavailable survey does not prevent proposing the day.
    return [];
  }
}

// Personal coverage has a different cutoff. No ahead access in this shared
// prompt. A later override replaces the original row, so exclude late edits too.
export async function proposalMoods(
  db: Db,
  project: string,
  window: Window | null,
  cast: { id: string; metadata: Record<string, unknown> | null }[],
) {
  const mood = new Map<string, number>();
  if (!window) return mood;
  const groups = new Map<string, string[]>();
  for (const person of cast) {
    const role = roleOf(person.metadata);
    if (!isTracked(role)) continue;
    const routine = realDateOf(reachOf(role, null, window.day), window.anchor);
    const through = routine < window.through ? routine : window.through;
    const ids = groups.get(through) ?? [];
    ids.push(person.id);
    groups.set(through, ids);
  }
  await Promise.all(
    [...groups].map(async ([through, ids]) => {
      const until = realDateOf(2, through) + "T00:00:00Z";
      const remaining = new Set(ids);
      try {
        // The newest score may be months older for someone who stopped
        // receiving news. No single chart should crowd another out of the page.
        for (let from = 0; remaining.size; from += 500) {
          const { data, error } = await db
            .from("mood_days")
            .select("character_id,score,override")
            .eq("project_id", project)
            .in("character_id", ids)
            .lte("day", through)
            .lt("updated_at", until)
            .not("score", "is", null)
            .order("day", { ascending: false })
            .order("character_id")
            .range(from, from + 499);
          if (error || !data) return;
          for (const m of data)
            if (remaining.delete(m.character_id)) mood.set(m.character_id, Number(m.override ?? m.score));
          if (data.length < 500) return;
        }
      } catch {
        // Optional personal mood never blocks the simulation.
        return;
      }
    }),
  );
  return mood;
}
