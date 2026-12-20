import { concernsAt, type PerformanceEntry, type Target } from "./concerns";
import type { OpeningMemory, Tactic } from "../rehearsal/types";

export const expectations = [
  "ask for evidence",
  "press for a decision",
  "ask for help",
  "hold back",
] as const;
type Expectation = (typeof expectations)[number];
const tactics: Record<Expectation, Tactic> = {
  "ask for evidence": "verify",
  "press for a decision": "press",
  "ask for help": "consult",
  "hold back": "pause",
};
export type Perspective = {
  id: string;
  project_id: string;
  character_id: string;
  partner_id: string | null;
  source_id: string;
  previous_id: string | null;
  seq: number;
  day: number;
  interpretation: string;
  expectation: string | null;
  use_in_room: boolean;
  withdrawn_at: string | null;
  withdrawal_reason: string | null;
};
export type PerspectiveDesk = {
  rows: Perspective[];
  partners: { id: string; name: string }[];
  drafts?: import("./perspective-drafts").Draft[];
};

// Reconstruct each chain separately. An unavailable link must not resurrect an
// older opt-in or turn a withdrawn piece of evidence into a surviving memory.
export function perspectivesAt(
  target: Target,
  day: number,
  entries: PerformanceEntry[],
  rows: Perspective[],
  partners: ReadonlySet<string>,
) {
  const sources = new Map(concernsAt(entries, day).flatMap((c) => c.history.map((e) => [e.id, e] as const)));
  const chains = new Map<string, Perspective[]>();
  const broken = new Set<string>();
  for (const r of rows
    .filter(
      (r) =>
        r.character_id === target.character &&
        r.project_id === target.project &&
        !r.withdrawn_at &&
        r.day <= day,
    )
    .sort((a, b) => a.seq - b.seq)) {
    const source = sources.get(r.source_id);
    const chain = chains.get(r.source_id) ?? [];
    const last = chain.at(-1);
    if (
      !source ||
      source.day > r.day ||
      r.previous_id !== (last?.id ?? null) ||
      (last && (r.day < last.day || last.partner_id !== r.partner_id)) ||
      (r.partner_id === null
        ? r.expectation !== null
        : r.partner_id === target.character ||
          !partners.has(r.partner_id) ||
          !expectations.some((e) => e === r.expectation))
    ) {
      broken.add(r.source_id);
      continue;
    }
    chain.push(r);
    chains.set(r.source_id, chain);
  }
  return Array.from(chains)
    .filter(([key]) => !broken.has(key))
    .map(([, chain]) => ({ first: chain[0], latest: chain[chain.length - 1] }))
    .sort((a, b) => b.latest.day - a.latest.day || b.latest.seq - a.latest.seq);
}

type Views = ReturnType<typeof perspectivesAt>;

// One starting expectation per partner. A newer reading wins even if an older
// source was more intense. Never send the wording to the other character.
export function predictions(views: Views) {
  const seen = new Set<string>();
  return views.flatMap(({ latest: r }) => {
    const target = r.partner_id;
    if (!target || seen.has(target) || !r.expectation) return [];
    seen.add(target);
    return [{ target, day: r.day, expected: tactics[r.expectation as Expectation] }];
  });
}

export function actingNotes(views: Views, names: ReadonlyMap<string, string>, partner?: string) {
  const seen = new Set<string>();
  return views
    .flatMap(({ latest: r }) => {
      if (r.partner_id) {
        if ((partner && partner !== r.partner_id) || seen.has(r.partner_id) || !names.has(r.partner_id))
          return [];
        seen.add(r.partner_id);
      }
      if (!r.use_in_room) return [];
      return [
        {
          day: r.day,
          interpretation: r.interpretation,
          ...(r.partner_id ? { partner: names.get(r.partner_id), expects: r.expectation } : {}),
        },
      ];
    })
    .slice(0, 3);
}

// The original wording and the revision retain their own dates. A prediction
// about someone else says nothing about the direction of a price or headline.
export function startingMemory(views: Views, history: PerformanceEntry[]): OpeningMemory | undefined {
  const chosen = views.find((v) => history.some((e) => e.id === v.latest.source_id));
  if (chosen) {
    const sourceDay = history.find((e) => e.id === chosen.latest.source_id)!.day;
    const read = (r: Perspective) => ({
      sourceDay,
      day: r.day,
      reading: r.interpretation,
      effect: "uncertain" as const,
    });
    return {
      first: read(chosen.first),
      latest: read(chosen.latest),
    };
  }
  // Approved evidence also leaves a trace without any extra work for a director.
  // Skip a bare opening, quiet-day fading and unsupported inferences about motives.
  const evidence = history.filter((e) => e.action === "reinforce" || e.action === "counter");
  if (!evidence.length) return;
  const read = (e: PerformanceEntry) => ({
    sourceDay: e.day,
    day: e.day,
    reading: e.action === "reinforce" ? "This made the concern feel more urgent." : "This eased the concern.",
    effect: e.action === "reinforce" ? ("raise" as const) : ("lower" as const),
  });
  return { first: read(evidence[0]), latest: read(evidence[evidence.length - 1]) };
}
