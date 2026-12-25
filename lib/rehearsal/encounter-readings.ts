import { attachRoutes, type RouteSession } from "./route-session";
import { allowedMoves } from "../characters/reasoning-pairs";
import { readProposal } from "../characters/reasoning";
import { evidenceLabels, type EvidenceKey, type Outlook, type Proposal } from "../characters/reasoning-types";
import type { PairPerspective, RelationshipFrame } from "./frames";
import type { EncounterObservation, EncounterReader } from "./reading-types";
import type { ReadingIssue } from "./reading-status";
import type { Actor, Scene } from "./types";

type PairScene = Scene & { perspective: PairPerspective };
type Witness = {
  name: string; stress: number; aim: string; outlook: Outlook; nextOutlook: Outlook;
  // A description of the public act only. May differ from director-facing narration.
  visible: string; distracted: boolean;
};
export type RecordEncounter = {
  (scene: PairScene, frame: RelationshipFrame, witnesses: [Witness, Witness]): void;
  // How the two people see each other after kept and cancelled evenings.
  // Present only when trust rules are on.
  inView?: (actors: Actor[]) => Actor[];
};
export type PendingReading = { scene: PairScene; observations: [EncounterObservation, EncounterObservation] };

function apply({ scene, observations }: PendingReading, replies: (Proposal | null | undefined)[]) {
  const sides = scene.perspective.sides;
  for (const [index, side] of sides.entries()) {
    const input = observations[index];
    // The provider boundary checked exact rule count and available private
    // evidence on first receipt. Recheck shape, standing and public context
    // on replay without retaining or re-fetching that private source material.
    const evidence = (Object.keys(evidenceLabels) as EvidenceKey[]).filter(k => k !== "history" || input.history);
    const reply = readProposal({ system: "", user: "", allowed: input.allowed, evidence, ruleCount: 7 }, replies[index]);
    if (!reply) continue;
    side.proposal = reply;
    side.after = reply.interpretation;
    side.why = reply.why;
  }
  // Keep the widest-pair selection in Watch. Within a pair prefer a changed
  // reading, breaking ties in encounter order. A fallback cannot invent a draft.
  const choice = sides.find(s => s.proposal && s.after !== s.before) ?? sides.find(s => s.proposal);
  if (choice?.proposal) scene.question = choice.proposal.question;
}

// Only the worker supplies this ephemeral callback. Historical observations
// are reconstructed in chronological order. Only today's meetings enter the
// queue, and no approval, draft prompt or key is written to Seed.
export function encounterReadings(project: string, day: number, previous: Scene[], pending: PendingReading[],
  routes?: RouteSession, inView?: RecordEncounter["inView"]) {
  const saved = new Map(previous.filter(s => s.day < day && s.perspective?.sides.some(p => p.proposal))
    .map(s => [JSON.stringify([s.day, s.perspective!.kind, s.left, s.right]), s.perspective!]));
  const memories = new Map<string, string>();
  const record: RecordEncounter = (scene, frame, witnesses) => {
    if (routes) attachRoutes(scene.perspective, routes);
    const sides = scene.perspective.sides;
    const observe = (index: 0 | 1): EncounterObservation => {
      const side = sides[index], witness = witnesses[index], other = witnesses[index === 0 ? 1 : 0];
      const visitor = side.actor === frame.other;
      const key = JSON.stringify([frame.kind, side.actor, side.partner]);
      const history = [memories.get(key), witness.distracted && "I was distracted when this conversation began."]
        .filter(Boolean).join(" ");
      const witnessed = witnesses.map(w => w.visible).join(" ");
      memories.set(key, "Day " + scene.day + " · " + witnessed);
      const standing = frame.kind === "research" ? "peer" : "shared";
      return {
        day: scene.day, kind: frame.kind, revision: frame.revision,
        self: { project, id: side.actor, name: witness.name, stress: witness.stress,
          revision: visitor ? frame.otherRevision : frame.hubRevision },
        partner: side.partner, partnerName: other.name, partnerRevision: visitor ? frame.hubRevision : frame.otherRevision,
        reading: side.before, history, witnessed, aim: witness.aim,
        // An offered time or a request for another test alone cannot establish
        // that anyone kept or broke a promise. Keep the engine's own outlook.
        signal: "ambiguous", outlook: witness.outlook, nextOutlook: witness.nextOutlook,
        standing, allowed: allowedMoves(standing),
      };
    };
    const item: PendingReading = { scene, observations: [observe(0), observe(1)] };
    if (scene.day === day) pending.push(item);
    else {
      const past = saved.get(JSON.stringify([scene.day, frame.kind, scene.left, scene.right]));
      if (!past || !sides.every((side,i) => {
        const old = past.sides[i];
        return old?.actor === side.actor && old.partner === side.partner && old.action === side.action;
      })) return;
      apply(item, past.sides.map((old,i) => old.before === sides[i].before &&
        old.after === old.proposal?.interpretation && old.why === old.proposal?.why ? old.proposal : null));
    }
  };
  if (inView) record.inView = inView;
  return record;
}

export async function interpretToday(pending: PendingReading[], read: EncounterReader) {
  const issues = new Set<ReadingIssue>();
  for (const item of pending) {
    const replies: (Proposal | null)[] = [];
    for (const input of item.observations) {
      try { replies.push(await read(input, code => issues.add(code))); }
      catch { issues.add("unavailable"); replies.push(null); }
    }
    apply(item, replies);
    // Validation applies to this exact observer and act, even if a reader
    // returned a proposal. Only an accepted side counts as a model reading.
    item.scene.perspective.sides.forEach((side, i) => {
      if (!side.proposal && replies[i]) issues.add("invalid");
    });
  }
  return [...issues];
}
