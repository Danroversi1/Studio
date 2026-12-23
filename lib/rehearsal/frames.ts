import type { Actor, Run, Scene } from "./types";

export type FrameKind = "research" | "home";
export type FrameFacts = {
  hubWork: string; otherWork: string; standing: string; exchange: string;
  hubReading: string; otherReading: string;
};
export type FrameSide = {
  rule: number;
  behavior: "recheck" | "explain" | "share" | "challenge" | "defer" | "protect" | "pursue" | "ask";
  knowledge: "knows" | "suspects" | "misbeliefs" | "conceals" | "unknown";
  outlook: "open" | "guarded" | "strained";
};
export type FramePolicy = { hub: FrameSide; other: FrameSide };
export type FrameRow = {
  project_id: string; kind: FrameKind; revision: number; hub_id: string; other_id: string;
  hub_revision: number; other_revision: number; concern_id: string; policy: FramePolicy;
};
export type PairSide = {
  proposal?: import("../characters/reasoning-types").Proposal;
  actor: string; partner: string; action: string; before: string; after: string; why: string;
};
export type PairPerspective = {
  kind: FrameKind; gap: number; sides: [PairSide, PairSide];
};
type Encounter = Scene & { perspective: PairPerspective };

export function changedPerspectives(run: Run, day: number): Encounter[] {
  return run.scenes.filter((s): s is Encounter => s.day === day &&
    !!s.perspective?.sides.some(p => p.before !== p.after))
    .sort((a, b) => b.perspective.gap - a.perspective.gap);
}

export const behaviors = {
  research: { hub: ["recheck", "explain"], other: ["share", "challenge"] },
  home: { hub: ["defer", "protect"], other: ["pursue", "ask"] },
} as const;

export type RelationshipFrame = {
  kind: FrameKind; revision: number; hub: string; other: string; concern: string;
  hubRevision: number; otherRevision: number; policy: FramePolicy;
};
export type RelationshipPolicy = { version: 1; frames: RelationshipFrame[] };

function projectSide(side: FrameSide, allowed: readonly string[]): FrameSide {
  if (!side || !Number.isInteger(side.rule) || side.rule < 1 || side.rule > 7 ||
      !allowed.includes(side.behavior) || !["open", "guarded", "strained"].includes(side.outlook) ||
      !["knows", "suspects", "misbeliefs", "conceals", "unknown"].includes(side.knowledge))
    throw Error("Invalid relationship choice");
  return { rule: side.rule, behavior: side.behavior, outlook: side.outlook, knowledge: side.knowledge };
}

// Even a wider future database view must never put free text in a saved seed.
// The view joins both current approved rule revisions. Concerns can decay
// during a run, so eligibility is checked when the actor chooses an aim.
export function relationshipPolicy(project: string, actors: Actor[], rows: FrameRow[]): RelationshipPolicy | undefined {
  const frames: RelationshipFrame[] = [];
  for (const row of rows) {
    if (row.project_id !== project) continue;
    const { kind, revision, hub_id: hub, other_id: other, concern_id: concern,
      hub_revision: hubRevision, other_revision: otherRevision } = row;
    if ((kind !== "research" && kind !== "home") || hub === other ||
        ![revision, hubRevision, otherRevision].every(n => Number.isSafeInteger(n) && n > 0) ||
        frames.some(f => f.kind === kind || f.hub !== hub || f.other === other || f.hubRevision !== hubRevision))
      throw Error("Inconsistent relationship approvals");
    if (!actors.some(a => a.id === hub) || !actors.some(a => a.id === other && a.concerns.some(c => c.id === concern))) continue;
    const allowed = behaviors[kind];
    frames.push({ kind, revision, hub, other, concern, hubRevision, otherRevision, policy: {
      hub: projectSide(row.policy?.hub, allowed.hub), other: projectSide(row.policy?.other, allowed.other),
    } });
  }
  // Conversation order must be independent of UUIDs, database and cast order.
  frames.sort((a,b) => Number(a.kind === "home") - Number(b.kind === "home"));
  return frames.length ? { version: 1, frames } : undefined;
}
