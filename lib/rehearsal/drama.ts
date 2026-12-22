import type { Actor, Cue, Goal, Tactic } from "./types";

export const actions: Record<Tactic, string> = {
  probe: "ask what evidence would change the other person’s mind",
  plan: "ask for a shared commitment",
  press: "press for a decision",
  verify: "ask for evidence",
  consult: "ask for help",
  pause: "hold back",
};

// Propose a piece of staging. Concern wording stays in the director's
// separate context and is never put into either character's mouth.
const order: Tactic[] = ["probe", "plan", "press", "verify", "consult", "pause"];
function encounter(a: string, x: Goal, b: string, y: Goal) {
  if (x.tactic === y.tactic)
    return `Do ${a} and ${b} agree on what would change their minds, or part ways here?`;
  if (order.indexOf(x.tactic) > order.indexOf(y.tactic)) return encounter(b, y, a, x);
  if (x.tactic === "probe") return `Does ${a} offer a counterexample or ask ${b} for one first?`;
  if (x.tactic === "plan") return `Can ${a} and ${b} agree on one commitment they can both keep?`;
  if (x.tactic === "press") {
    if (y.tactic === "verify")
      return `Does ${b} give ${a} an answer now or insist on seeing the evidence first?`;
    if (y.tactic === "consult")
      return `Does ${a} give ${b} time to ask for help or demand an answer in private?`;
    return `Does ${a} insist on a promise or let ${b} walk away?`;
  }
  if (x.tactic === "verify") {
    if (y.tactic === "consult")
      return `Do ${a} and ${b} bring in someone they trust or test the evidence themselves?`;
    return `Does ${a} ask ${b} for proof now or let the question hang between them?`;
  }
  return `Does ${a} ask ${b} for help or take the decision on alone?`;
}

// Private, director-facing staging. Use authored conditions to distinguish
// similar requests. These questions are never shared with a character.
function request(lead: Actor, goal: Goal, partner: Actor) {
  if (!goal.partners.includes(partner.id)) return;
  const a = lead.name.replace(/^The /, "the "),
    b = partner.name.replace(/^The /, "the ");
  const text = goal.aim + " " + goal.test;
  if (goal.tactic === "press") {
    if (
      /\b(test|experiment|trial)\b/i.test(text) &&
      /\b(change (?:\w+ )?minds?|prove .+ wrong|disprove|falsif\w+)\b/i.test(text)
    )
      return `Does ${b} tell ${a} what result would change their mind before the test, or wait to see the outcome?`;
    if (
      /\b(promise|commitment|together|our future)\b/i.test(text) &&
      /\b(work (?:intervenes|calls|interrupts|gets in the way)|(?:day|time|evening|weekend) together.{0,65}\bwork)\b/i.test(
        text,
      )
    )
      return `Does ${b} promise ${a} a day together even if work calls, or ask for more time?`;
  }
  if (
    (goal.tactic === "consult" || goal.tactic === "verify") &&
    /\b(attribution|wrong name|naming)\b/i.test(text) &&
    /\b(viewers|broadcast|story|newsroom)\b/i.test(text)
  )
    return goal.tactic === "verify"
      ? `Does ${a} ask ${b} for a second source or leave the name out of the story?`
      : `Does ${a} name someone on ${b}’s word or hold the story for a second source?`;
}

export function stage(
  a: Actor,
  x: Goal,
  b: Actor,
  y: Goal,
  expectedByA: Tactic,
  expectedByB: Tactic,
  repeat: boolean,
  sharedTitle?: string,
  joint?: [Cue, Cue],
) {
  if (repeat && (expectedByA !== y.tactic || expectedByB !== x.tactic)) {
    const [observer, other, expected, actual] =
      expectedByA !== y.tactic
        ? ([a.name, b.name, expectedByA, y.tactic] as const)
        : ([b.name, a.name, expectedByB, x.tactic] as const);
    return `${observer} expected ${other} to ${actions[expected]}. When they ${actions[actual]} instead, should ${observer} change course or stand firm?`;
  }
  // A personal request stays addressed to its intended partner even if both saw a report.
  for (const [lead, goal, peer] of [[a, x, b], [b, y, a]] as const) {
    if (!goal.partners.includes(peer.id)) continue;
    if (goal.tactic === "probe")
      return `Does ${lead.name} offer a result that would change their own mind first, or ask ${peer.name} to go first?`;
    if (goal.tactic === "plan")
      return `Does ${peer.name} offer ${lead.name} a date they can both keep, or ask for more time?`;
  }
  // Private staging only. Both people must have noticed the same report
  // for the goals they are pursuing now. Their inner questions stay private.
  if (joint && joint[0].concern === x.concern && joint[1].concern === y.concern) {
    const [first, second] = joint;
    const release =
      first.angle === "release"
        ? { owner: a, other: b, goal: x, partner: second }
        : second.angle === "release"
          ? { owner: b, other: a, goal: y, partner: first }
          : undefined;
    if (release && release.goal.tactic === "verify") {
      const { owner, other, partner } = release;
      if (partner.angle === "evaluation")
        return (
          "Does " +
          owner.name +
          " repeat the release checks quietly or confront " +
          other.name +
          " about what those checks could have missed?"
        );
      if (partner.angle === "standard")
        return (
          "Does " +
          owner.name +
          " bring " +
          other.name +
          " the old test results now or wait for a blind retest?"
        );
    }
  }
  if (
    sharedTitle &&
    /\bindependent\b/i.test(sharedTitle) &&
    /\b(audits?|evaluations?|inspections?)\b/i.test(sharedTitle) &&
    /\b(test|testing|safeguards?|review)\b/i.test([x.aim, x.test, y.aim, y.test].join(" "))
  ) {
    if (/\b(stop|shut (?:it )?down|intervene)\b/i.test(x.aim + " " + y.aim))
      return `Do ${a.name} and ${b.name} give an outside reviewer the power to stop the work, or keep the final decision for themselves?`;
    return `Do ${a.name} and ${b.name} let an independent reviewer set the test or insist on setting it themselves?`;
  }
  return request(a, x, b) ?? request(b, y, a) ?? encounter(a.name, x, b.name, y);
}
