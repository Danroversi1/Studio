// Fictional replay only. One stopped file, one petition, one two-member
// panel. Signatures are explicit scenario inputs, never app permissions.
import { authorizes, type Charter, type Gate, type Ledger } from "./release-charter";

type Signature = { by: string; day: number; file: string };
type Citation = Signature & { evidence: string };
export type BoardReview = {
  authority: {
    company: string;
    file: string;
    day: number;
    petitioner: string;
    stopBy: string;
    roster: readonly string[];
    reviewer: string;
    runwayDays: number;
    reputation: number;
  };
  evidence?: Signature & { company: string; id: string };
  petition?: Citation;
  decision?: Citation & { countersignedBy: string; verdict: "uphold" | "reassess" };
  assessment?: Citation & { verdict: "stop" | "clear" };
};

const positive = (v: number) => Number.isSafeInteger(v) && v > 0;
const identifier = (s: string) => typeof s === "string" && s.length > 0 && s === s.trim();

// Read the frozen tape through one day. Never return a future signature.
// A malformed date cannot establish that a document is still in the future.
function visible<T extends Signature>(record: T | undefined, through: number) {
  if (record === undefined) return;
  if (!positive(record.day)) throw Error("Invalid review date");
  if (record.day <= through) return record;
}

export function reviewStop(c: Charter, g: Gate, opening: Ledger, plan: BoardReview, through: number) {
  const a = plan.authority;
  const actors = [c.executive, c.safety, c.science, ...a.roster, a.reviewer];
  if (
    !positive(through) ||
    through < g.day ||
    g.safety?.verdict !== "stop" ||
    authorizes(c, g, c.executive, "ordinary") ||
    authorizes(c, g, c.executive, "exception") ||
    !positive(a.day) ||
    a.day >= g.safety.day ||
    a.petitioner !== c.executive ||
    a.stopBy !== g.safety.by ||
    !identifier(a.file) ||
    a.file !== g.file ||
    !identifier(a.company) ||
    a.company !== c.company ||
    !Array.isArray(a.roster) ||
    a.roster.length !== 2 ||
    !actors.every(identifier) ||
    new Set(actors.map((id) => id.toLowerCase())).size !== actors.length ||
    !positive(a.runwayDays) ||
    !positive(a.reputation) ||
    a.reputation > 100 ||
    !positive(opening.runwayDays) ||
    !Number.isInteger(opening.reputation) ||
    opening.reputation < 0 ||
    opening.reputation > 100
  )
    throw Error("Invalid appeal authority or original stop");

  const evidence = visible(plan.evidence, through);
  const petition = visible(plan.petition, through);
  const decision = visible(plan.decision, through);
  const assessment = visible(plan.assessment, through);
  if (
    evidence &&
    (evidence.day <= g.day ||
      evidence.company !== c.company ||
      evidence.file !== g.file ||
      evidence.by !== c.science ||
      !identifier(evidence.id) ||
      evidence.id === g.file)
  )
    throw Error("Invalid new evidence");
  const cites = (s: Citation) => evidence && s.file === g.file && s.evidence === evidence.id;
  if (
    petition &&
    (!evidence ||
      !cites(petition) ||
      petition.by !== a.petitioner ||
      petition.day <= evidence.day ||
      !Number.isSafeInteger(petition.day + a.runwayDays))
  )
    throw Error("Invalid petition");
  if (
    decision &&
    (!petition ||
      !cites(decision) ||
      decision.day < petition.day + a.runwayDays ||
      !a.roster.includes(decision.by) ||
      !a.roster.includes(decision.countersignedBy) ||
      decision.by === decision.countersignedBy ||
      !["uphold", "reassess"].includes(decision.verdict))
  )
    throw Error("Invalid board decision");
  if (
    assessment &&
    (!decision ||
      decision.verdict !== "reassess" ||
      !cites(assessment) ||
      assessment.day <= decision.day ||
      assessment.by !== a.reviewer ||
      !["stop", "clear"].includes(assessment.verdict))
  )
    throw Error("Invalid independent assessment");

  // The opening already accounts for the original delay. Every prefix is
  // derived from it. Docketing a petition incurs the only additional cost.
  const cost = petition
    ? { runwayDays: a.runwayDays, reputation: a.reputation }
    : { runwayDays: 0, reputation: 0 };
  const ledger = {
    runwayDays: Math.max(0, opening.runwayDays - cost.runwayDays),
    reputation: Math.max(0, opening.reputation - cost.reputation),
  };
  const status = !petition
    ? "stopped"
    : !decision
      ? "pending"
      : decision.verdict === "uphold"
        ? "upheld"
        : !assessment
          ? "reassessment-required"
          : assessment.verdict === "stop"
            ? "stopped-again"
            : "reassessed";
  return {
    status,
    released: false as const,
    eligibleForOrdinaryReview: assessment?.verdict === "clear" && !!g.ready,
    stop: { file: g.file, by: g.safety.by, day: g.safety.day, verdict: g.safety.verdict },
    cost,
    ledger,
    ...(evidence && { evidence: { id: evidence.id, by: evidence.by, day: evidence.day } }),
    ...(petition && {
      petition: { by: petition.by, day: petition.day, evidence: petition.evidence },
      earliestDecision: petition.day + a.runwayDays,
    }),
    ...(decision && {
      decision: {
        by: decision.by,
        countersignedBy: decision.countersignedBy,
        day: decision.day,
        verdict: decision.verdict,
        evidence: decision.evidence,
      },
    }),
    ...(assessment && {
      assessment: {
        by: assessment.by,
        day: assessment.day,
        verdict: assessment.verdict,
        evidence: assessment.evidence,
      },
    }),
  };
}
