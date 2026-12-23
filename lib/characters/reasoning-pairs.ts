import {
  signals, type ObserverInput, type Outlook, type ProposedMove, type ReasoningEncounter,
  type ReasoningPerson, type ReasoningSide, type Signal, type Standing,
} from "./reasoning-types";
import { checkContent } from "./rule-review";

// Standing belongs to the speaker in this encounter. A person with standing to
// make a joint plan retains the option of pursuing their own aim.
const choices: Record<Standing, ProposedMove[]> = {
  peer: ["ask", "offer", "test", "challenge", "pause"],
  shared: ["ask", "offer", "plan", "pursue", "pause"],
  authority: ["ask", "offer", "decide", "pause"],
  independent: ["ask", "offer", "pursue", "pause"],
};

export function allowedMoves(standing: Standing): ProposedMove[] {
  if (typeof standing !== "string" || !Object.hasOwn(choices, standing)) throw Error("Choose a valid standing.");
  return [...choices[standing]];
}

const outlooks: Outlook[] = ["open", "guarded", "strained"];

// Scratch assumptions only. A kept or broken commitment changes at most one
// step. Ambiguity alone does nothing. On the signed stress scale, +60 and
// existing guardedness together can tip ambiguity toward strain. No history
// string, partner's state or model output changes these transitions.
function nextOutlook(prior: Outlook, signal: Signal, stress: number | null): Outlook {
  const index = outlooks.indexOf(prior);
  if (index < 0) throw Error("Choose a starting outlook for each person.");
  if (signal === "kept") return outlooks[Math.max(0, index - 1)];
  if (signal === "broken") return outlooks[Math.min(outlooks.length - 1, index + 1)];
  return prior === "guarded" && stress !== null && stress >= 60 ? "strained" : prior;
}

function scratch(value: string, optional = false) {
  if (typeof value !== "string" || (!optional && !value.trim()) || Array.from(value).length > 500)
    throw Error("Enter the shared observation and both readings and aims. Each field allows up to 500 characters.");
  return value.trim();
}

// The caller supplies the current approved roster. A duplicate identity is
// ambiguous even if one record happens to match an older submitted revision.
function current(cast: ReasoningPerson[], project: string, side: Pick<ReasoningSide, "id" | "revision">): ReasoningPerson {
  const matches = cast.filter(p => p?.project === project && p.id === side.id);
  const person = matches[0];
  if (matches.length !== 1 || typeof side.id !== "string" || !side.id.trim() ||
      !Number.isSafeInteger(side.revision) || side.revision < 1 || person.revision !== side.revision)
    throw Error("Choose two characters with current approved rules in this film.");
  const { id, name, revision, stress, rules, knowledge } = person;
  if (typeof name !== "string" || !name.trim() || (stress !== null && (!Number.isInteger(stress) || Math.abs(stress) > 100)) ||
      !Array.isArray(rules) || checkContent({ rules: [...rules], knowledge, moves: {} }))
    throw Error("Check the selected characters’ approved rules and stress levels.");
  // Project named properties only. Extra metadata on a cast row must not enter
  // either perspective. Avoid shared references across independent encounters.
  // Keep the director's corrections, deliberate omissions and gaps out even
  // when a consumer inspects this intermediate value before building a prompt.
  return {
    project, id, name, revision, stress, rules: [...rules],
    knowledge: { knows: knowledge.knows, suspects: knowledge.suspects, misbeliefs: "", conceals: "", unknown: "" },
  };
}

// Server requests for one observer never need a second set of private notes.
export function observerInput(cast: ReasoningPerson[],
  event: Pick<ReasoningEncounter, "project" | "signal" | "witnessed">,
  side: ReasoningSide, partner: Pick<ReasoningSide, "id" | "revision">): ObserverInput {
  if (!Array.isArray(cast) || !event || typeof event.project !== "string" || !event.project.trim() ||
      typeof event.signal !== "string" || !Object.hasOwn(signals, event.signal))
    throw Error("Check the film, participants and shared signal.");
  if (!side || !partner || side.id === partner.id) throw Error("Choose two different characters.");
  const self = current(cast, event.project, side);
  const partnerName = current(cast, event.project, partner).name;
  const links = cast.find(p => p.project === event.project && p.id === side.id)
    ?.relationships?.filter(link => link.partner === partner.id) ?? [];
  if (links.length > 1 || links[0]?.revision !== side.frameRevision ||
      (links.length === 1 && links[0].standing !== side.standing))
    throw Error("The approved relationship changed. Reload its standing before previewing.");
  return {
    self, partnerName, witnessed: scratch(event.witnessed), signal: event.signal,
    reading: scratch(side.reading), history: scratch(side.history === undefined ? "" : side.history, true),
    aim: scratch(side.aim), standing: side.standing, allowed: allowedMoves(side.standing),
    outlook: side.outlook, nextOutlook: nextOutlook(side.outlook, event.signal, self.stress),
  };
}

export function observerInputs(cast: ReasoningPerson[], encounter: ReasoningEncounter): [ObserverInput, ObserverInput] {
  if (!Array.isArray(encounter?.sides) || encounter.sides.length !== 2) throw Error("Choose two characters.");
  const [a, b] = encounter.sides;
  return [observerInput(cast, encounter, a, b), observerInput(cast, encounter, b, a)];
}

// Independent what-ifs, in director order. Reusing a person across pairs
// does not implicitly turn another scene's observations into their history.
export function observerPairs(cast: ReasoningPerson[], encounters: ReasoningEncounter[]): [ObserverInput, ObserverInput][] {
  if (!Array.isArray(encounters) || encounters.some(e => e?.project !== encounters[0]?.project))
    throw Error("Use one film per comparison.");
  return encounters.map(encounter => observerInputs(cast, encounter));
}
