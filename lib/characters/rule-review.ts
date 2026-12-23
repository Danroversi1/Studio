import type { CharacterProfile } from "./fields";
import { profileIntegrityError } from "./integrity";
import { concernsAt, type PerformanceEntry } from "./concerns";
import type { Tactic } from "../rehearsal/types";

// Only approved tactic IDs can cross into a rehearsal. Private prose stays here.
export const lenses = [
  ["knows", "Knows", "Facts available to this person on this day."],
  ["suspects", "Suspects", "An interpretation they could still question."],
  ["misbeliefs", "Gets wrong", "A false belief and what contradicts it."],
  ["conceals", "Deliberately withholds", "What they choose to keep from someone and why."],
  ["unknown", "Doesn’t know", "Whose information is out of reach, or which question remains open."],
] as const;
export type Knowledge = Record<(typeof lenses)[number][0], string>;
export const knowledgeText = (value: string) => value.trim() || "Unknown";
export const moveLabels: Record<Tactic, string> = {
  probe: "Ask what would change their mind",
  plan: "Ask for a shared commitment",
  verify: "Ask for evidence",
  consult: "Ask for help",
  pause: "Hold back",
  press: "Press for a decision",
};
export type Moves = Record<string, Tactic>;
export type ConcernEntry = PerformanceEntry & { project_id: string; character_id: string; settle_when: string | null };
export type OpenConcern = { id: string; title: string; condition: string };

// Filter before reconstructing history. Never send the ledger or another person's
// evidence, notes or inactive concerns to the character editor.
export function reviewConcerns(project: string, character: string, day: number, entries: ConcernEntry[]): OpenConcern[] {
  const mine = entries.filter(e => e.project_id === project && e.character_id === character);
  return concernsAt(mine, day).flatMap(({ root, resolved, intensity }) =>
    !resolved && intensity > 0 && root.title && root.kind
      ? [{ id: root.id, title: root.title, condition: root.settle_when ?? "" }]
      : []
  );
}

// Auto is the absence of an override, never a seventh stored tactic.
export function chooseMove(previous: Moves, id: string, choice: Tactic | "auto"): Moves {
  const moves = { ...previous };
  if (choice === "auto") delete moves[id];
  else moves[id] = choice;
  return moves;
}
export type RuleContent = { rules: string[]; knowledge: Knowledge; moves: Moves };
export type RuleVersion = RuleContent & {
  project_id: string;
  character_id: string;
  revision: number;
  profile_version: number;
  day: number;
  status: "draft" | "approved";
};
export type RuleInput = RuleContent & {
  project: string;
  character: string;
  revision: number;
  profileVersion: number;
  day: number;
  approve: boolean;
};

export function checkContent({ rules, knowledge, moves }: RuleContent): string | null {
  if (!Array.isArray(rules) || rules.length < 5 || rules.length > 7 ||
      rules.some(r => typeof r !== "string" || !r.trim() || /[\r\n]/.test(r) || Array.from(r).length > 320))
    return "Write five to seven rules, one per line, up to 320 characters each.";
  if (!knowledge || typeof knowledge !== "object" || Object.keys(knowledge).length !== lenses.length ||
      lenses.some(([key]) => typeof knowledge[key] !== "string" || Array.from(knowledge[key]).length > 1000))
    return "Check all five knowledge fields. Each allows up to 1,000 characters.";
  if (!moves || typeof moves !== "object" || Array.isArray(moves) || Object.keys(moves).length > 50 ||
      Object.entries(moves).some(([id,move]) =>
        !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id) ||
        typeof move !== "string" || !Object.hasOwn(moveLabels, move)))
    return "Choose a valid opening move for up to 50 active concerns.";
  return null;
}

export function reviewState(row: RuleVersion, profileVersion: number, day: number, concerns: OpenConcern[]) {
  if (row.day !== day || row.profile_version !== profileVersion ||
      Object.keys(row.moves).some(id => !concerns.some(c => c.id === id))) return "outdated";
  return row.status;
}

type ProfileSource = Pick<CharacterProfile, "confirmed" | "version"> & {
  entity_id: string;
  project_id: string;
};

// A director must select a single character. Only short cues reach the editor.
// Never convert a biographical excerpt into a rule or reveal private notes by default.
export function firstDraft(project: string, character: string, day: number, profiles: ProfileSource[], history: RuleVersion[]) {
  const profile = profiles.find(p => p.entity_id === character && p.project_id === project);
  if (!profile || profile.version < 1 || history.some(r => r.project_id === project && r.character_id === character)) return null;
  const issue = profileIntegrityError(profile.confirmed);
  const sources = [
    ["expertise", "Work"], ["desires", "Wants"], ["fears", "Fears"], ["beliefs", "Beliefs"],
    ["relationships", "Relationships"], ["pressure", "Under pressure"], ["stress_voice", "Voice under stress"],
  ] as const;
  const cues = issue ? [] : sources.flatMap(([key, label]) => {
    const line = profile.confirmed[key]?.replace(/\s+/g, " ").trim();
    if (!line) return [];
    const chars = Array.from(line);
    return [{ label, text: chars.length <= 160 ? line : chars.slice(0,159).join("").trimEnd() + "…" }];
  });
  const row: RuleVersion = {
    project_id: project, character_id: character, revision: 0, profile_version: profile.version, day, status: "draft",
    rules: [], knowledge: { knows: "", suspects: "", misbeliefs: "", conceals: "", unknown: "" }, moves: {},
  };
  return { row, issue, cues };
}
export type FirstDraft = NonNullable<ReturnType<typeof firstDraft>> & { name: string; concerns: OpenConcern[] };
