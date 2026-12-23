import type { Knowledge } from "./rule-review";
import type { FrameSide } from "../rehearsal/frames";

export type Outlook = FrameSide["outlook"];
export const standings = {
  peer: "Exchange knowledge as peers",
  shared: "Decide a shared commitment",
  authority: "Request a decision within my remit",
  independent: "Speak only for myself",
} as const;
export type Standing = keyof typeof standings;
export const moveNames = {
  ask: "Ask for clarification",
  offer: "Offer help",
  test: "Propose a test",
  challenge: "Challenge a claim",
  plan: "Propose a shared commitment",
  decide: "Request a decision within my remit",
  pursue: "Pursue my own aim",
  pause: "Hold back",
} as const;
export type ProposedMove = keyof typeof moveNames;
export const signals = {
  ambiguous: "Ambiguous response",
  kept: "A commitment was kept",
  broken: "A commitment was broken",
} as const;
export type Signal = keyof typeof signals;

export type ApprovedStanding = {
  partner: string; revision: number; standing: "peer" | "shared"; outlook: Outlook;
};

// Only members with current approved rules enter the director's scratch space.
export type ReasoningPerson = {
  project: string; id: string; name: string; revision: number; stress: number | null;
  rules: string[]; knowledge: Knowledge; relationships?: ApprovedStanding[];
};
export type ReasoningSide = {
  id: string; revision: number; standing: Standing; outlook: Outlook;
  reading: string; history: string; aim: string; frameRevision?: number;
};
export type ReasoningEncounter = {
  project: string; witnessed: string; signal: Signal; sides: [ReasoningSide, ReasoningSide];
};
export type ObserverInput = {
  self: ReasoningPerson; partnerName: string; standing: Standing;
  reading: string; history: string; aim: string;
  witnessed: string; signal: Signal; outlook: Outlook; nextOutlook: Outlook;
  allowed: ProposedMove[];
};
export const evidenceLabels = {
  witnessed: "What I saw", reading: "My prior view", history: "My experience", aim: "My own aim",
  stress: "My stress", outlook: "My outlook", knows: "What I know", suspects: "What I suspect",
} as const;
export type EvidenceKey = keyof typeof evidenceLabels;
export type ReasoningPrompt = {
  system: string; user: string; allowed: ProposedMove[]; ruleCount: number; evidence: EvidenceKey[];
};
export type Proposal = {
  interpretation: string; why: string; nextMove: ProposedMove; question: string;
  rule: number; evidence: EvidenceKey[];
};
export type ReasoningPreview = {
  actor: string; stress: number | null; name: string; partnerName: string; outlook: Outlook; nextOutlook: Outlook;
  prompt: ReasoningPrompt;
};

export type ReadingRequest = Pick<ReasoningEncounter, "project" | "witnessed" | "signal"> & {
  day: number; self: ReasoningSide; partner: Pick<ReasoningSide, "id" | "revision">;
  name: string; partnerName: string; stress: number | null;
};
