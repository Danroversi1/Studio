import type { CharacterProfile } from "./fields";
import { profileIntegrityError } from "./integrity";

// Director-only working notes. A gap in knowledge does not imply a secret.
// These versions never enter dialogue, public character profiles or rehearsal seeds.
export const lenses = [
  ["knows", "Knows", "Facts available to this person on this day."],
  ["suspects", "Suspects", "An interpretation they could still question."],
  ["misbeliefs", "Gets wrong", "A false belief and what contradicts it."],
  ["conceals", "Deliberately withholds", "What they choose to keep from someone and why."],
  ["unknown", "Doesn’t know", "Whose information is out of reach, or which question remains open."],
] as const;
export type Knowledge = Record<(typeof lenses)[number][0], string>;
export type RuleContent = { rules: string[]; knowledge: Knowledge };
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

export function checkContent({ rules, knowledge }: RuleContent): string | null {
  if (!Array.isArray(rules) || rules.length < 5 || rules.length > 7 ||
      rules.some(r => typeof r !== "string" || !r.trim() || /[\r\n]/.test(r) || Array.from(r).length > 320))
    return "Write five to seven rules, one per line, up to 320 characters each.";
  if (!knowledge || typeof knowledge !== "object" || Object.keys(knowledge).length !== lenses.length ||
      lenses.some(([key]) => typeof knowledge[key] !== "string" || Array.from(knowledge[key]).length > 1000))
    return "Check all five knowledge fields. Each allows up to 1,000 characters.";
  if (!knowledge.knows.trim() || !knowledge.unknown.trim())
    return "Describe what this character knows and what remains outside their knowledge.";
  return null;
}

export function reviewState(row: RuleVersion, profileVersion: number, day: number) {
  if (row.day !== day || row.profile_version !== profileVersion) return "outdated";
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
    rules: [], knowledge: { knows: "", suspects: "", misbeliefs: "", conceals: "", unknown: "" },
  };
  return { row, issue, cues };
}
export type FirstDraft = NonNullable<ReturnType<typeof firstDraft>> & { name: string };
