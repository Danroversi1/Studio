import type { ObserverInput, Proposal, ProposedMove, ReasoningPerson } from "../characters/reasoning-types";
import type { ReadingIssue } from "./reading-status";
import type { FrameKind } from "./frames";

// Built from one encounter. Approved text can only be added inside the leased
// worker for this observer. Neither prompts nor rule records go into a seed.
export type EncounterObservation = Omit<ObserverInput, "self"> & {
  day: number; kind: FrameKind; revision: number; partner: string; partnerRevision: number;
  self: Pick<ReasoningPerson, "project" | "id" | "name" | "revision" | "stress">;
};

export type EncounterReader = (input: EncounterObservation, fallback?: (reason: ReadingIssue) => void) => Promise<Proposal | null>;

export type ReadingMove = { day: number; partner: string; move: ProposedMove };
