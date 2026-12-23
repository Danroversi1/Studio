// Private, one-opening export. No engine invocation or learned history here.
import { createHash } from "node:crypto";
import { byRole } from "../characters/roles";
import { realDateOf } from "../knowledge/timeline";
import { openingPolicy, type MoveRow } from "./opening-moves";
import { relationshipPolicy, type FrameRow } from "./frames";
import { makeSeed, type Raw } from "./sources";
import type { Actor, Pressure, Seed } from "./types";
import type { Aim } from "./goal-judge";

export const protocol = "learning-emergence-v1";
type Person = Omit<Actor, "concerns" | "views" | "scored" | "expectations"> & {
  day: number; revision: number; profile_version: number; moves: MoveRow["moves"]; fingerprint: string;
};
type Root = Pick<Pressure, "id" | "title" | "kind" | "test" | "fade" | "intensity"> & {
  character_id: string; action: string; stake: string | null; used: boolean; seq: number;
};
type Export = Pick<Raw, "day" | "today" | "prices" | "snapshots" | "rules" | "influences"> & {
  project: string; anchor: string; unsupported: boolean; people: Person[]; aims: Root[];
  frames: (FrameRow & { fingerprint: string })[]; markets: Raw["desk"]["markets"];
  stakes: (Raw["desk"]["stakes"][number] & { committed: boolean })[];
};

function requireOpening(ok: unknown): asserts ok {
  if (!ok) throw Error("Incomplete or changed Emergence opening");
}

export function fingerprint(value: unknown) {
  const sorted = JSON.stringify(value, (_, v) => v && typeof v === "object" && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v);
  return createHash("sha256").update(sorted).digest("hex");
}

// The private input is a single JSON document from scripts/emergence-opening.sql.
// Project only fields used by rehearsal. Never copy private rule prose into a seed.
export function prepareOpening(input: string) {
  const x = JSON.parse(input) as Export;
  const { project, day, anchor, today, people, frames, aims, stakes } = x;
  requireOpening(project && day === 1 && today === "2026-12-23" && anchor === "2026-11-20" &&
    x.unsupported === false && people.length === 3 && frames.length === 2 && aims.length === 4 &&
    x.snapshots.length === 88 && x.prices.length === 33 && x.rules.length === 78 &&
    x.influences.length === 2 && x.markets.length === 2 && stakes.length === 2);
  const named = (name: string) => people.find(a => a.name.split(" ")[0] === name);
  const johnny = named("Johnny"), ilya = named("Ilya"), marie = named("Marie");
  requireOpening(johnny && ilya && marie && new Set(people.map(p => p.id)).size === 3);
  const valid = (v: string) => /^[0-9a-f]{64}$/.test(v);
  const revisions = people.map(p => {
    requireOpening(valid(p.fingerprint) && p.day === day && p.revision > 0 && p.profile_version > 0);
    return [p.id, p.revision, p.profile_version, p.fingerprint];
  });
  const facts = frames.map(f => {
    const other = f.kind === "research" ? ilya : marie;
    requireOpening(valid(f.fingerprint) && f.project_id === project && f.hub_id === johnny.id &&
      f.other_id === other.id && f.hub_revision === johnny.revision && f.other_revision === other.revision &&
      aims.some(a => a.character_id === other.id && a.id === f.concern_id && a.intensity > 0));
    return [f.kind, f.revision, f.fingerprint];
  });
  // Labels reviewed against these four frozen settlement conditions. These
  // bind observed milestones only, never a character's inferred private state.
  const objectives: [string, Aim][] = [];
  const actors = byRole(people.map((p): Actor => {
    const concerns = aims.filter(c => c.character_id === p.id).map((c): Pressure => {
      requireOpening(c.action === "open" && !c.used && c.title && c.test && c.intensity > 0 && c.fade === 0);
      const stake = stakes.find(s => s.id === c.stake && s.character_id === p.id);
      requireOpening(!c.stake || stake);
      const objective: Aim = p === ilya ? "method" : p === marie || c.kind === "Aspiration" ? "date" : "independent";
      objectives.push([c.id, objective]);
      return { id: c.id, title: c.title, test: c.test, kind: c.kind, intensity: c.intensity, fade: c.fade,
        stake: stake?.id, commitment: stake?.committed ? "linked" : undefined };
    });
    requireOpening(concerns.length === (p === johnny ? 2 : 1));
    const { id, name, role, stress, happiness, restStress, restHappiness, rate, threshold } = p;
    return { id, name, role, stress, happiness, restStress, restHappiness, rate, threshold,
      scored: false, views: [], expectations: [], concerns };
  }));
  requireOpening(new Set(objectives.map(([id]) => id)).size === 4);
  const relationships = relationshipPolicy(project, actors, frames);
  requireOpening(relationships?.frames.length === 2);
  const intentPolicy = openingPolicy(project, day, actors,
    people.map(p => ({ project_id: project, day: p.day, character_id: p.id, moves: p.moves })));
  const base = makeSeed({ day, today, anchor, actors, rules: x.rules, snapshots: x.snapshots,
    prices: x.prices, influences: x.influences, desk: { day, stakes, markets: x.markets, links: [] },
    regions: [], surveys: {} });
  const seed: Seed = { ...base, relationships, intentPolicy, directorBeats: [],
    emotionalFeedback: true, relationshipLearning: true, interpretSilence: true };
  requireOpening(seed.exposures.length === 90);
  // After makeSeed, anchor supplies only the retest and policy draw key.
  // The actual cutoffs, market history and report dates never shift.
  const draws = Array.from({ length: 10 }, (_, i) => realDateOf(i + 1, anchor));
  return { protocol, source: fingerprint(x), revisions, facts, objectives, seed, draws };
}

export type Opening = ReturnType<typeof prepareOpening>;
export function verifyOpening(opening: Opening, expected: string) {
  requireOpening(opening.protocol === protocol && fingerprint(opening) === expected);
  return opening.draws.map(anchor => ({ ...opening.seed, anchor }));
}

// The authorized owner's frozen copy works even after an approval or the
// live clock changes. Both paths still require the precommitted digest.
export function readOpening(input: string): Opening {
  const parsed = JSON.parse(input);
  return parsed?.protocol === protocol ? parsed as Opening : prepareOpening(input);
}
