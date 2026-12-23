import type { CastRole } from "../characters/roles";
import type { Region, Theme } from "../society/sources";
export const DAYS = 30;
type Reading = { day: number; sourceDay: number; reading: string; effect: Cue["effect"] };
export type OpeningMemory = { first: Reading; latest: Reading };
export type Pressure = {
  id: string;
  title: string;
  kind: "Fear" | "Aspiration";
  test: string;
  intensity: number;
  fade: number;
  stake?: string;
  commitment?: string;
  sharing?: import("./sharing").Sharing;
  used?: string[];
  memory?: OpeningMemory;
};
export type Actor = {
  id: string;
  name: string;
  role: CastRole;
  stress: number;
  happiness: number;
  restStress: number;
  restHappiness: number;
  rate: number;
  threshold: number;
  scored: boolean;
  concerns: Pressure[];
  views: { partner: string; trust: number; respect?: number }[];
  expectations?: { target: string; expected: Tactic; day: number }[];
};
export type Investigation = {
  id: string;
  date: string;
  title: string;
  question: string;
  reason: string;
  concern: string;
};
export type Cue = {
  angle?: "evaluation" | "standard" | "release";
  question?: string;
  earlier?: { key: string; date: string; title: string; reached: number };
  id: string; // exact source identity, including version or market day
  subject: string; // same underlying subject over time
  title: string;
  date: string;
  reason: string;
  type: "Report" | "Market";
  movement?: number;
  recorded?: string;
  concern: string;
  effect: "raise" | "lower" | "uncertain";
  stress: number;
  happiness: number;
};
export type Survey = {
  region: Region;
  theme: Theme;
  trend: "better" | "worse";
  source: string;
  date: string;
};
export type Exposure = {
  actor: string;
  day: number;
  through: string | null;
  coverage: boolean;
  cues: Cue[];
  investigations?: Investigation[];
  surveys: Survey[];
};
// Private cursor for matching reports across scheduled days. "Encountered"
// means available in this person's feed, not that they acted on the report.
export type ReportReach = {
  start: number;
  day: number;
  people: {
    actor: string;
    seen: string[];
    encountered: [string, number][];
    approved: [string, string[]][];
  }[];
};
export type Seed = {
  routeLearning?: true;
  // Approved, finite choices only. Free-form rules and relationship notes stay in review.
  relationships?: import("./frames").RelationshipPolicy;
  // Local counterfactual only. Keep both meetings but remove the carry between them.
  withoutCarry?: boolean;
  // Missing on archived runs, whose original decisions must replay exactly.
  intentPolicy?: { version: 1; moves: { actor: string; concern: string; tactic: Tactic }[] };
  reportReach?: ReportReach;
  directorBeats?: import("./director-beats").DirectorBeat[];
  emotionalFeedback?: boolean;
  relationshipLearning?: boolean;
  // Omitted by archived rehearsals with uniform waiting costs.
  interpretSilence?: boolean;
  // Reconstructed on the server for a paired, hypothetical reading only.
  afterSend?: { actor: string; request: string; day: number; stress: number };
  mistakeSeed?: string; // Offline sensitivity stream only. Never changes lab evidence.
  // Optional, local to a validated private replay. Never accepted by a server action.
  experience?: import("./decision").Experience;
  perspectivesUnavailable?: boolean;
  day: number;
  anchor: string | null;
  today: string;
  actors: Actor[];
  exposures: Exposure[];
  regions: Region[];
};
export type Experiment = { actor: string; region: Region; theme: Theme; strength: 1 | 2 | 3 };
export type Tactic = "probe" | "plan" | "verify" | "press" | "pause" | "consult";
export type Goal = {
  readingMove?: import("./reading-types").ReadingMove;
  concern: string;
  intensity: number;
  aim: string;
  test: string;
  kind: Pressure["kind"];
  commitment?: string;
  stake?: string;
  sharing?: import("./sharing").Sharing;
  tactic: Tactic;
  why: string;
  since: number;
  started: number;
  task: string;
  initiative: boolean;
  partners: string[];
  responseTo?: { target: string; day: number; expected: Tactic; actual: Tactic };
};
export type Recall = import("./memory").Recall;
export type Dispatch = {
  inReplyTo?: string;
  request: string;
  kind: "share" | "challenge" | "withhold" | "wait" | "audit";
  recipient?: string;
  text: string;
  why: string;
};
export type Letter = {
  inReplyTo?: string;
  request: string;
  sender: string;
  sent: number;
  text: string;
  question: string;
};
export type Step = {
  routeNotes?: import("./route-watch").RouteNote[];
  // Belongs to this actor alone. Never copied into a partner's step or sources.
  afterMeeting?: "distracted" | "present";
  directorBeats?: import("./director-beats").DirectorBeat[];
  receptions?: import("./demand").Reception[];
  viewChanges?: import("./exchange-memory").ViewChange[];
  mistake?: import("./lapse").Mistake;
  waitingStrain?: number;
  silence?: { before: number; rise: number; waitingDays: number; reading: string };
  relief?: { reason: "answer" | "good news" | "reassurance"; drop: number };
  observations?: import("./receipts").ExchangeReceipt[];
  nextMove?: { receipt: string; request: string; text: string; why: string; recipient?: string };
  notices?: {
    demand?: boolean;
    gentle?: boolean;
    apologyFor?: import("./apology").DemandLink;
    request: string;
    from: string;
    sent: number;
    text: string;
  }[];
  labReplies?: { request: string; text: string }[];
  dispatch?: Dispatch;
  answer?: {
    request: string;
    sender: string;
    kind: "hold" | "ask" | "continue";
    text: string;
    why: string;
    update?: import("./acknowledgment").UpdateDecision;
  };
  // Older feedback always asked for another example.
  feedback?: { kind?: "ack"; request: string; from: string; sent: number; text: string }[];
  inbox?: Letter[];
  actor: string;
  day: number;
  through: string | null;
  stress: number;
  happiness: number;
  burden: number;
  response: string;
  cue?: Cue;
  investigations?: Investigation[];
  survey?: Survey;
  shift: number;
  goal?: Goal;
  recalled?: Recall;
  impression?: string;
  turn?: {
    kind: "redirect" | "adapt" | "release" | "replace" | "reconsider" | "respond";
    cueChangedAim?: boolean;
    before: string;
    why: string;
  };
  changed: boolean;
  crossing: boolean;
};
export type Inference = {
  observer: string;
  sourceDay?: number;
  target: string;
  expected: Tactic;
  observed: Tactic;
  basis: string;
  nextExpected: Tactic;
  update: string;
};
export type Scene = {
  appointment?: { agreed: number; actions: import("./route-experience").Attendance[] };
  perspective?: import("./frames").PairPerspective;
  thread: number; // index of the first encounter in this run, never a persistent ID
  day: number;
  left: string;
  right: string;
  cause: string;
  question: string;
  readings: Inference[];
  repeat: boolean;
};
export type Run = { steps: Step[]; scenes: Scene[] };
