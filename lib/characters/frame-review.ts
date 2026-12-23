// Only the director sees these notes. The rehearsal reads a separate, narrow view.
import type { FrameKind, FramePolicy, FrameRow, FrameSide, FrameFacts } from "../rehearsal/frames";
import { lenses, reviewConcerns, type ConcernEntry, type Knowledge, type OpenConcern, type RuleVersion } from "./rule-review";
import { isTracked } from "../sim/rules";
import { byRole, roleOf } from "./roles";

export const kinds = ["research", "home"] as const;
export const behaviorOptions = {
  research: {
    hub: { recheck: "Step back and recheck", explain: "Talk through the test" },
    other: { share: "Admit a mistake, ask for advice", challenge: "Ask what could disprove it" },
  },
  home: {
    hub: { defer: "Postpone a commitment", protect: "Protect shared time" },
    other: { pursue: "Act on my own opportunity", ask: "Ask for clarity first" },
  },
} as const;
export const outlookOptions = { open: "Open", guarded: "Guarded", strained: "Strained" } as const;
export type FrameVersion = FrameRow & { status: "draft" | "approved"; facts: FrameFacts };
export type FrameInput = Omit<FrameVersion, "status"> & { approve: boolean };
type Member = { id: string; name: string; metadata: Record<string, unknown> | null };
export type ProfileCue = {
  project_id: string; entity_id: string; version: number; expertise: string | null; relationships: string | null;
};
export type FramePerson = {
  id: string; name: string; revision: number; profile: number;
  work: string; relationships: string; rules: string[]; knowledge: Knowledge; concerns: (OpenConcern & { held: boolean })[];
};

function short(value: string | null, limit = 300) {
  const text = Array.from((value ?? "").replace(/\s+/g, " ").trim());
  return text.length <= limit ? text.join("") : text.slice(0,limit-1).join("").trimEnd() + "…";
}

// A later draft does not revoke an approval. Rule approvals remain useful across
// days, independently of the shorter lifetime of their optional opening moves.
export function frameCast(project: string, day: number, members: Member[], profiles: ProfileCue[],
  decisions: RuleVersion[], entries: ConcernEntry[]) {
  return byRole(members.flatMap(m => {
    const role = roleOf(m.metadata);
    if (!isTracked(role)) return [];
    const profile = profiles.find(p => p.entity_id === m.id && p.project_id === project);
    const approval = decisions.filter(r => r.project_id === project && r.character_id === m.id && r.status === "approved")
      .sort((a,b) => b.revision - a.revision)[0];
    if (!profile || !approval || approval.profile_version !== profile.version) return [];
    return [{
      id: m.id, name: m.name, role, profile: profile.version, revision: approval.revision,
      work: short(profile.expertise), relationships: short(profile.relationships),
      rules: approval.rules, knowledge: approval.knowledge,
      concerns: reviewConcerns(project, m.id, day, entries).map(c => ({
        ...c, held: approval.day === day && approval.moves[c.id] === "pause",
      })),
    }];
  }));
}

const names = ["hubWork","otherWork","standing","exchange","hubReading","otherReading"] as const;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const objectWith = (x: unknown, keys: readonly string[]) =>
  typeof x === "object" && x !== null && !Array.isArray(x) &&
  Object.keys(x).length === keys.length && keys.every(k => Object.hasOwn(x,k));

export function checkFrame(x: FrameInput): string | null {
  if (!x || !kinds.includes(x.kind) || typeof x.approve !== "boolean" ||
      [x.project_id,x.hub_id,x.other_id,x.concern_id].some(id => typeof id !== "string" || !uuid.test(id)) ||
      x.hub_id === x.other_id || !Number.isSafeInteger(x.revision) || x.revision < (x.approve ? 1 : 0) ||
      [x.hub_revision,x.other_revision].some(v => !Number.isSafeInteger(v) || v < 1))
    return "Check the two characters, the opening concern and the saved draft.";
  if (!objectWith(x.facts,names) || names.some(k => {
    const text = x.facts[k];
    return typeof text !== "string" || !text.trim() || Array.from(text).length > 500;
  })) return "Complete the shared facts and both private readings. Each allows 500 characters.";
  if (!objectWith(x.policy,["hub","other"])) return "Choose both sides of the relationship.";
  for (const role of ["hub","other"] as const) {
    const side = x.policy[role];
    if (!objectWith(side,["rule","behavior","knowledge","outlook"]) ||
        !Number.isInteger(side.rule) || side.rule < 1 || side.rule > 7 ||
        typeof side.behavior !== "string" || !Object.hasOwn(behaviorOptions[x.kind][role],side.behavior) ||
        !lenses.some(([key]) => key === side.knowledge) ||
        typeof side.outlook !== "string" || !Object.hasOwn(outlookOptions,side.outlook))
      return "Check each person’s rule, behavior, knowledge and outlook.";
  }
  return null;
}

export function sourceProblem(frame: FrameRow, people: FramePerson[]): string | null {
  const hub = people.find(p => p.id === frame.hub_id);
  const other = people.find(p => p.id === frame.other_id);
  if (!hub || !other || hub.revision !== frame.hub_revision || other.revision !== frame.other_revision)
    return "The cast or approved rules changed. Prepare a fresh draft using current approvals.";
  if (!other.concerns.some(c => c.id === frame.concern_id))
    return "The opening concern is no longer active. Choose a new concern and save a fresh draft.";
  for (const [person, side] of [[hub,frame.policy.hub],[other,frame.policy.other]] as const) {
    if (!person.rules[side.rule - 1] || (side.knowledge !== "unknown" && !person.knowledge[side.knowledge]?.trim()))
      return "Choose an approved rule and a knowledge field with content, or select Unknown.";
  }
  return null;
}

export function pairingProblem(frame: FrameRow, counterpart?: FrameRow) {
  if (!counterpart || counterpart.project_id !== frame.project_id || counterpart.kind === frame.kind) return null;
  if (counterpart.hub_id !== frame.hub_id || counterpart.other_id === frame.other_id)
    return "Use the same central character in both scenes and a different partner in each.";
  return null;
}

// Use only this speaker’s own approved rules for an editable suggestion. No
// knowledge is inferred from the words of a rule, cue or someone else's reading.
function suggestSide(kind: FrameKind, role: "hub" | "other", self: FramePerson, partner: FramePerson): FrameSide {
  const related = kind === "research" ? /\b(?:test|research|method|evidence|result|hypothesis|scientific|experiment)\b/i
    : /\b(?:plan|plans|home|evening|partner|shared|time|promise|commitment|future|deadline)\b/i;
  const words = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
  const name = words(partner.name);
  const rule = self.rules.map((text, index) => ({
    text, rule: index + 1,
    score: (related.test(text) ? 1 : 0) + (name && (" " + words(text) + " ").includes(" " + name + " ") ? 2 : 0),
  })).sort((a,b) => b.score - a.score)[0];
  const line = rule.text;
  const behavior = kind === "research"
    ? role === "hub" ? (/\b(explain|talk|describe)\b/i.test(line) ? "explain" : "recheck")
      : (/\b(disprove|falsif\w*|challenge|overturn)\b/i.test(line) ? "challenge" : "share")
    : role === "hub" ? (/\b(protect|keep|honor|honour)\b/i.test(line) ? "protect" : "defer")
      : (/\b(pursue|alone|own|deadline|independent\w*)\b/i.test(line) ? "pursue" : "ask");
  return { rule: rule.rule, behavior, knowledge: "unknown", outlook: "open" };
}

export function suggestFrame(project: string, kind: FrameKind, revision: number, hub: FramePerson,
  other: FramePerson, concern: string): FrameInput | null {
  if (hub.id === other.id || !other.concerns.some(c => c.id === concern) || !hub.rules.length || !other.rules.length)
    return null;
  const policy: FramePolicy = {
    hub: suggestSide(kind,"hub",hub,other),
    other: suggestSide(kind,"other",other,hub),
  };
  const research = kind === "research";
  const readings: Record<FrameSide["behavior"], string> = {
    recheck: `I think ${other.name} would rather give me time to double-check than get a quick answer.`,
    explain: `I can talk ${other.name} through the test without discussing my own work.`,
    defer: `I think ${other.name} can give me more time if I explain why the decision is hard.`,
    protect: `I think ${other.name} needs to see that I’ve set aside time for us.`,
    share: `I trust ${hub.name} to question my result. I might learn more if I go first and name my doubts.`,
    challenge: `I trust ${hub.name} to show me how to prove myself wrong.`,
    ask: `I want to know whether I can count on ${hub.name} before I change my own plans.`,
    pursue: `I want time together, but I can’t wait for ${hub.name} to decide what I do next.`,
  };
  const facts: FrameFacts = {
    hubWork: hub.work, otherWork: other.work,
    standing: research
      ? "Both can challenge a method. Neither can make a release decision for the other’s organization."
      : "Both have a say in shared time. Each can make independent commitments.",
    exchange: research
      ? "A result one researcher chooses to share and advice on how to test it."
      : "A concrete plan for time together and an honest answer about what each can promise.",
    hubReading: short(readings[policy.hub.behavior]),
    otherReading: short(readings[policy.other.behavior]),
  };
  return { project_id: project, kind, revision, hub_id: hub.id, other_id: other.id,
    hub_revision: hub.revision, other_revision: other.revision, concern_id: concern, facts, policy, approve: false };
}
