import type { Actor, Cue, Goal, Pressure, Seed, Step, Tactic } from "./types";
import { frameIntention } from "./pair-encounters";
import { openingMove } from "./opening-moves";
import { surprise, type Mind } from "./mind";
import type { Recall } from "./memory";
import type { BeatLink } from "./director-beats";

const normalize = (s: string) =>
  " " +
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim() +
  " ";

// Names are resolved only against the cast. A name in somebody else's concern
// cannot be used by this person to select a partner.
export function namedCast(actors: Pick<Actor, "id" | "name">[]) {
  const roster = actors.map((a) => ({ id: a.id, name: normalize(a.name) }));
  const unique = roster.filter(
    (a) =>
      a.name.trim().length > 1 &&
      !["will", "may", "can", "the", "and"].includes(a.name.trim()) &&
      roster.filter((b) => a.name === b.name).length === 1,
  );
  return (own: string, title: string, test: string) => {
    const fields = [normalize(title), normalize(test)];
    return unique
      .filter(
        (a) =>
          a.id !== own &&
          fields.some((field) => {
            // A longer name (including our own) cannot introduce a namesake.
            if (!field.includes(a.name)) return false;
            for (const other of roster)
              if (other.name !== a.name && other.name.includes(a.name))
                field = field.replaceAll(other.name, " ");
            return field.includes(a.name);
          }),
      )
      .map((a) => a.id);
  };
}

type Agenda = { mind: Mind; goal?: Goal; attention: Map<string, number>; stress: number };
type Priority = { c: Pressure; level: number };
const tasks: Record<Tactic, string> = {
  probe: "Offer one result that would change your own mind, then ask what would change theirs.",
  plan: "Propose a concrete time or next step both people can protect.",
  pause: "Decide what would make it safe to return to this.",
  verify: "Find evidence that could overturn the first explanation.",
  press: "Secure one commitment that can be checked later.",
  consult: "Ask for a second opinion before choosing a side.",
};

// Turn a settlement condition into something playable. No outcome is presumed.
function nextMove(c: Pressure, tactic: Tactic) {
  const condition = c.test.toLowerCase();
  if (tactic === "press") {
    if (/\b(reproduce\w*|replicat\w*)\b/.test(condition))
      return "Secure an independent attempt to reproduce the result under real conditions.";
    if (/\b(shut .+ down|intervene|stop the system)\b/.test(condition))
      return "Get agreement on who can call a halt before going further.";
    if (/\bchange (?:\w+ )?minds?\b/.test(condition))
      return "Get both sides to name a result that would change their minds.";
    if (/\b(together|promise)\b/.test(condition))
      return "Set a time and agree on what would count as keeping the promise.";
  }
  if (tactic === "verify") {
    if (/\b(harm|damage)\b/.test(condition))
      return "Work backwards from the suspected harm. Find the first decision that could have allowed it.";
    if (/\b(attribution|corroboration|origin|source)\b/.test(condition))
      return "Trace the claim back to its source and look for independent confirmation.";
    if (/\b(threshold|standard)\b/.test(condition))
      return "Compare the proposed decision with the original standard.";
    if (/\b(correction|uncertainty)\b/.test(condition))
      return "Find the exact point where a possibility became a certainty.";
    if (/\b(monitored|unmonitored)\b/.test(condition))
      return "Check whether the result holds when nobody appears to be watching.";
  }
  return tasks[tactic];
}

export function decide(
  person: Actor,
  state: Agenda,
  active: Priority[],
  day: number,
  named: ReturnType<typeof namedCast>,
  cue?: Cue,
  recalled?: Recall,
  attentionBeforeCue?: number,
  link?: BeatLink,
  policy?: Seed["intentPolicy"],
  relationships?: Seed["relationships"],
  goals?: import("./goal-policy").GoalPolicy,
): Pick<Step, "goal" | "changed" | "turn"> {
  const prior = state.goal;
  const score = ({ c, level }: Priority, beforeCue?: number) => {
    const attention = beforeCue !== undefined && c.id === cue?.concern ? beforeCue : (state.attention.get(c.id) ?? 0);
    return level + attention + (prior?.concern === c.id ? 2 : 0);
  };
  const rank = (beforeCue?: number) => {
    return [...active].sort(
      (a, b) => score(b, beforeCue) - score(a, beforeCue) || b.level - a.level || a.c.id.localeCompare(b.c.id),
    );
  };
  const ranked = rank();
  if (!ranked.length)
    return {
      changed: !!prior,
      turn: prior
        ? {
            kind: "release",
            before: prior.aim,
            why: "The last active concern faded. Its outcome is still open.",
          }
        : undefined,
    };
  // The director can put a particular existing concern in play today.
  // Tomorrow competition resumes with the usual fading attention.
  const preference = goals && !link && state.stress < person.threshold && ranked.length > 1
    ? goals.priorities(person, day, ranked.map(p => [p.c.id, score(p)]))
    : undefined;
  const priority = (link && ranked.find(p => p.c.id === link.concern)) ||
    (preference && ranked.find(p => p.c.id === preference)) || ranked[0];
  const { c } = priority;
  const previous = prior?.concern === c.id ? prior : undefined;
  const started = previous?.started ?? day;
  const pressure = state.attention.get(c.id) ?? 0;
  const fear = c.kind === "Fear";
  const frame = relationships?.frames.find(f => f.other === person.id && f.concern === c.id);
  const choice = policy?.moves.find(m => m.actor === person.id && m.concern === c.id)?.tactic;
  const address = frame && frameIntention(frame, choice === "pause");
  const partners = address?.partners ?? named(person.id, c.title, c.test);
  // A named person can be approached sooner than an independent reviewer.
  const delay = partners.length === 1 ? 3 : 7;
  const mismatch = previous && surprise(state.mind, day);
  const relevant = cue?.concern === c.id;
  const paused = state.stress >= person.threshold;
  const review = !paused && recalled?.concern === c.id;
  // Untagged historical seeds keep their original defaults, including under pressure.
  const initial = address ?? (policy && openingMove(c, partners, choice));
  let tactic: Tactic = initial?.tactic ?? (fear ? "verify" : "press");
  let why = initial?.why ?? (fear
    ? "Test the strongest unresolved fear before acting."
    : "Turn the strongest aspiration into a concrete step.");
  let task: string | undefined;
  let initiative = false;
  let responseTo: Goal["responseTo"];
  if (paused) {
    tactic = "pause";
    why = "The pressure has become too much to act today.";
  } else if (address) {
    // The partner and standing have already been approved for this aim.
    // A cue can raise its priority but cannot add authority over the partner.
    task = address.task;
  } else if (initial && link?.concern === c.id && (link.reading === "opportunity" || link.reading === "threat")) {
    // Urgency can move an aim to the front without creating decision rights.
    why = (link.reading === "threat" ? "The risk feels closer. " : "There is an opening now. ") + initial.why;
  } else if (link && link.concern === c.id) {
    // The director supplies a reading, never a scripted outcome. Protect an
    // ambition differently from investigating a fear. No keyword inference:
    // private text must never select a partner or become a public allegation.
    switch (link.reading) {
      case "responsibility":
        tactic = "verify";
        why = "My own choice may have played a part. I need to check what followed from it.";
        task = "Trace the decision back through the record, including my own part in it.";
        break;
      case "threat":
        tactic = fear ? "consult" : "press";
        why = fear ? "The danger feels closer. I need someone else to check my judgment."
          : "I could lose what I have been working toward if I wait.";
        task = fear ? "Get a second assessment of the danger before responding."
          : "Secure a decision on the next step before the opportunity closes.";
        break;
      case "opportunity":
        tactic = fear ? "verify" : "press";
        why = fear ? "This could put the fear to rest if it holds up." : "There is a chance to make progress now.";
        task = fear ? "Check whether this actually satisfies the test." : nextMove(c, tactic);
        break;
      case "doubt":
        tactic = fear ? "verify" : "consult";
        why = "The assumption behind my plan may be wrong.";
        task = fear ? "Look for the evidence that would contradict my first interpretation."
          : "Ask someone else to challenge the premise before moving ahead.";
        break;
    }
  } else if (review) {
    tactic = recalled.action;
    why = recalled.reason;
    task = recalled.next;
  } else if (relevant && cue.effect === "uncertain") {
    tactic = "verify";
    why = "Check the lead before relying on it.";
    task = cue.question;
  } else if (mismatch && previous.tactic === "press" && !relevant &&
      (!initial || partners.includes(mismatch.target))) {
    tactic = "consult";
    why = "The last answer was unexpected. Find out what it would take to get agreement.";
    task = "Ask what would change the other person’s mind before pressing again.";
    responseTo = mismatch;
    initiative = true;
  } else if (pressure <= -5) {
    tactic = "pause";
    why = "Recent signals make waiting less costly.";
  } else if (pressure >= 5 && initial) {
    why = "The concern feels more urgent. " + initial.why;
  } else if (pressure >= 5) {
    tactic = fear ? "consult" : "press";
    why = fear
      ? "Seek a second opinion while the risk feels urgent."
      : "Use the opening to secure a concrete commitment.";
  } else if (previous && !relevant && previous.initiative) {
    // Do not repeat a failed demand every quiet day, or assume it was accepted.
    tactic = previous.tactic;
    task = previous.task;
    initiative = true;
    why = "Keep the revised approach until there is a reason to change it.";
  } else if (previous && !relevant && (initial ? initial.tactic === "verify" : fear) && previous.tactic === "verify" && day - previous.since >= delay) {
    tactic = "consult";
    initiative = true;
    why = delay + " days of checking have left this open. Seek another perspective.";
    task =
      partners.length === 1
        ? "Ask the person involved to give their account before drawing a conclusion."
        : "Seek an independent account and compare it with the first explanation.";
  } else if (previous && !relevant && (initial ? initial.tactic === "press" : !fear) && previous.tactic === "press" && day - previous.since >= 7) {
    tactic = "verify";
    initiative = true;
    why = "A week has passed without a decision. Try a smaller demonstration.";
    task = "Find one part of the goal that can be tested without waiting for agreement.";
  }
  const keep = previous?.tactic === tactic;
  const goal: Goal = {
    concern: c.id,
    intensity: priority.level,
    aim: c.title,
    test: c.test,
    ...(c.sharing && {sharing: c.sharing}),
    kind: c.kind,
    commitment: c.commitment,
    stake: c.stake,
    tactic,
    why,
    started,
    since: keep ? previous.since : day,
    task: task ?? nextMove(c, tactic),
    partners,
    initiative,
    responseTo,
  };
  const switched = prior && !previous;
  const stillActive = switched && ranked.some((p) => p.c.id === prior.concern);
  // Re-run the same tie-break after fading but before today's signal. Merely
  // mentioning an aim that would have switched anyway creates no new choice.
  const cueChangedAim =
    !!stillActive && attentionBeforeCue !== undefined && rank(attentionBeforeCue)[0].c.id !== c.id;
  const changed = !!prior && (!keep || !!responseTo || !!review);
  const turn: Step["turn"] = switched
    ? {
        kind: stillActive ? "redirect" : "replace",
        cueChangedAim,
        before: prior.aim,
        why: !stillActive
          ? "The previous concern faded."
          : link
            ? "The director’s event put this concern first today."
            : cueChangedAim
              ? "The new information changed which aim came first."
              : "The other concern now carries more weight after fading and changes in attention.",
      }
    : changed
      ? { kind: review ? "reconsider" : responseTo ? "respond" : "adapt", before: prior!.aim, why }
      : undefined;
  return { goal, changed, turn };
}
