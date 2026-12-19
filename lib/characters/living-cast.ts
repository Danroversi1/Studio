import { bound, isTracked } from "../sim/rules";
import { realDateOf } from "../knowledge/timeline";
import { concernsAt, type Entry } from "./concerns";
import { byRole, roleOf } from "./roles";
import { sharedThrough } from "./world-cues";

type Person = { id: string; name: string; metadata: Record<string, unknown> | null };
export type HistoryRow = Omit<Entry, "event_id" | "event_title" | "event_day" | "withdrawal_reason"> & {
  character_id: string;
};
type Start = { character_id: string; start_stress: number; start_happiness: number };
type Change = { character_id: string; day: number; d_stress: number; d_happiness: number };
export type Arc = { speaker: string; partner: string; day: number; seq: number; reason: string };
type Snapshot = {
  character_id: string;
  run_date: string;
  items: {
    item_id: string;
    title: string;
    source: string;
    published_at: string | null;
    retrieved_at: string;
  }[];
};

export function livingCast(
  people: Person[],
  entries: HistoryRow[],
  starts: Start[],
  changes: Change[],
  day: number,
  anchor?: string | null,
) {
  return byRole(
    people.map(({ id, name, metadata }) => {
      const role = roleOf(metadata);
      const through = anchor ? sharedThrough(anchor, day, role, role) : null;
      const mine = entries.filter((e) => e.character_id === id);
      const previous = new Map(
        concernsAt(mine, day - 1)
          .filter((c) => !c.resolved)
          .map((c) => [c.root.id, c.intensity]),
      );
      const open = concernsAt(mine, day)
        .filter((c) => !c.resolved)
        .map((c) => {
          if (!c.root.title || !c.root.kind || !c.root.settle_when) throw Error("Incomplete concern");
          const prior = previous.get(c.root.id);
          return {
            ...c,
            title: c.root.title,
            kind: c.root.kind,
            test: c.root.settle_when,
            delta: prior === undefined ? null : c.intensity - prior,
          };
        });
      const start = starts.find((s) => s.character_id === id);
      const ledger = changes.filter((c) => c.character_id === id && c.day <= day);
      const mood = isTracked(role)
        ? {
            stress: bound((start?.start_stress ?? 0) + ledger.reduce((n, c) => n + c.d_stress, 0)),
            happiness: bound((start?.start_happiness ?? 0) + ledger.reduce((n, c) => n + c.d_happiness, 0)),
            baseline: !start && !ledger.length,
          }
        : null;
      return { id, name, role, open, through, mood };
    }),
  );
}
export type Member = ReturnType<typeof livingCast>[number];
export type Pressure = Member["open"][number];

export function availableReports(snapshots: Snapshot[], person: Pick<Member, "id" | "through">) {
  const { id, through } = person;
  if (!through) return [];
  const start = realDateOf(-5, through);
  const seen = new Set<string>();
  return snapshots
    .filter((s) => s.character_id === id && s.run_date >= start && s.run_date <= through)
    .sort((a, b) => b.run_date.localeCompare(a.run_date))
    .flatMap((s) =>
      s.items.flatMap((item) => {
        const date = (item.published_at ?? item.retrieved_at)?.slice(0, 10);
        if (
          !item.item_id ||
          !item.title ||
          !date ||
          !item.retrieved_at ||
          date > through ||
          item.retrieved_at.slice(0, 10) > through ||
          seen.has(item.item_id)
        )
          return [];
        seen.add(item.item_id);
        return [{ date, title: item.title, source: item.source }];
      }),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
}

const normalized = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

// A named person is a lead for the director, never evidence of reciprocal knowledge.
export function encounters(cast: Member[], arcs: Arc[], day: number) {
  const names = cast.map((p) => normalized(p.name));
  function mentions(c: Pressure, p: Member) {
    const name = normalized(p.name);
    return (
      !!name &&
      names.filter((n) => n === name).length === 1 &&
      [c.title, c.root.note, c.test].some((t) => (" " + normalized(t) + " ").includes(" " + name + " "))
    );
  }
  const latest = new Map<string, Arc>();
  for (const r of arcs) {
    if (r.day > day) continue;
    const key = r.speaker + ":" + r.partner;
    const old = latest.get(key);
    if (!old || r.day > old.day || (r.day === old.day && r.seq > old.seq)) latest.set(key, r);
  }
  const active = cast.filter((p) => p.open.some((c) => c.intensity > 0));
  return active
    .flatMap((a, i) =>
      active.slice(i + 1).flatMap((b) => {
        const left = a.open.filter((c) => c.intensity > 0),
          right = b.open.filter((c) => c.intensity > 0);
        const x = left.find((c) => mentions(c, b)),
          y = right.find((c) => mentions(c, a));
        const ab = latest.get(a.id + ":" + b.id),
          ba = latest.get(b.id + ":" + a.id);
        if (!x && !y && !ab && !ba) return [];
        const first = x ?? left[0],
          second = y ?? right[0];
        return [
          {
            a,
            b,
            first,
            second,
            ab,
            ba,
            namedBy: [...(x ? [a.name] : []), ...(y ? [b.name] : [])],
            strength: Math.min(first.intensity, second.intensity),
          },
        ];
      }),
    )
    .sort((l, r) => r.namedBy.length - l.namedBy.length || r.strength - l.strength);
}

// A rehearsal choice, not a prediction or a line of dialogue. Keep the names
// attached to the actual concern kinds regardless of cast ordering.
export function sceneChoice({ a, b, first, second }: ReturnType<typeof encounters>[number]) {
  if (first.kind !== second.kind) {
    const [seeking, worried] = first.kind === "Fear" ? [b, a] : [a, b];
    return `What could ${seeking.name} ask ${worried.name} to try that would put the fear to the test? What result would each accept before they start?`;
  }
  if (first.kind === "Fear")
    return `What if protecting ${a.name} meant ${b.name} had to vouch for something they couldn’t verify? Where would ${b.name} draw the line?`;
  const cost = a.open.find((c) => c.intensity > 0 && c.root.id !== first.root.id);
  const other = b.open.find((c) => c.intensity > 0 && c.root.id !== second.root.id);
  if (cost || other) {
    const [asked, asking] = cost ? [a, b] : [b, a];
    return `What could ${asking.name} ask ${asked.name} to commit to today, before this is settled? “${(cost ?? other)!.title}” What would keeping the promise cost?`;
  }
  return `What could ${b.name} ask ${a.name} to commit to today? What might ${a.name} have to give up to keep that promise?`;
}
