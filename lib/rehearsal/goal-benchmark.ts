import { isDeepStrictEqual as same } from "node:util";
import { comparison, differentEvenings, checkCredit, required } from "./learning-benchmark";
import { calendars, learningFixture } from "./learning-fixture";
import { goalPolicy, type Credit } from "./goal-policy";
import { objective, version } from "./goal-judge";
import { evaluateGoal } from "./goal-outcomes";
import type { Seed } from "./types";
import type { Values, Action } from "./learning";

const frozen = "f58f6a1d21f017ee9c835b4fb040407e2ca08decca12b8141895619b245a5493";
const { play, matched, restores, priorActs, digest } = comparison;
type Control = Parameters<typeof goalPolicy>[2] & { ignorePreferencesAt?: { actor: string; day: number } };
function replay(seed: Seed, learning: boolean, control: Control = {}) {
  const goals = goalPolicy(seed, learning, control);
  const arm = play(seed, learning, { goals, ...control });
  return { ...arm, credits: goals.credits, agenda: goals.agenda };
}
type Arm = ReturnType<typeof replay>;
type Picked = Arm["moves"] extends Map<string, infer T> ? T : never;

function lead(values: Values, action: Action) {
  const other = Object.entries(values).filter(([a]) => a !== action).map(([, n]) => n);
  return other.length && values[action] != null ? values[action] - Math.max(...other) : 0;
}

// Reject a tie at the top even if the chosen alternative started below it.
// Context costs may also create a tie or reverse a raw preference.
export function margins(before: Values, off: Values, after: Values, ranked: Values, from: Action, to: Action) {
  const prior = lead(before, from), effective = lead(off, from), learned = lead(after, to);
  const final = lead(ranked, to);
  return { prior, effective, learned, final, strict: from !== to && Math.min(prior, effective, learned, final) > 1e-8 };
}

function receipt(arm: Arm, credit: Credit) {
  if (credit.route === "request")
    return checkCredit(arm, { ...credit, action: "verify", reason: "updated" });
  const { actor, observation, day, decision, decisionDay } = credit;
  const move = [...arm.moves.values()].find(m => m.choice.id === decision && m.choice.actor === actor &&
    m.choice.day === decisionDay);
  const signal = arm.path.steps.find(s => s.actor === actor && s.day === day)
    ?.observations?.find(r => r.id === observation);
  if (!move || !signal || signal.kind !== credit.signal || signal.actor !== actor || signal.day !== day ||
      signal.actionDay >= day) throw Error("Missing exchange observation");
  return { receipt: signal, wrong: signal.request !== move.act.request || signal.actionDay !== decisionDay };
}

function prior(arm: Arm, day: number) {
  return [priorActs(arm, day), arm.path.scenes.filter(s => s.day < day).map(s =>
    [s.day, s.left, s.right, s.perspective?.sides.map(p => p.action), s.readings.map(r => r.observed)])];
}

function trace(seed: Seed, on: Arm, off: Arm, move: Picked, base: Picked, isolated: Arm, credit: Credit) {
  const { day, actor, situation, before } = move.choice;
  const { observation } = credit;
  const evidence = receipt(on, credit);
  const minus = replay(seed, true, { omitLesson: observation });
  const kept = minus.credits.find(c => c.observation === observation);
  if (!restores(minus, move, base) || !same(kept, { ...credit, delta: 0, applied: "omitted" }) ||
      !same(prior(on, day), prior(minus, day)) || !same(receipt(minus, credit), evidence)) return;
  const evenings = differentEvenings(on.evenings, off.evenings, day, isolated.evenings, minus.evenings);
  const gap = margins(before, base.ranked, move.choice.after, move.ranked, base.action, move.action);
  const aim = seed.actors.find(a => a.id === actor)!.concerns.find(c => c.id === situation)!;
  const later = evaluateGoal(objective(aim.test), actor, move.act.request, day, on.path, off.path, isolated.path, minus.path);
  return {
    actor, day, situation, decision: move.choice.id, request: move.act.request, observation,
    from: base.act.verb, to: move.act.verb, before, after: move.choice.after, gap,
    wrong: evidence.wrong, risk: (credit.signal === "declined" && base.act.verb === "audit") ||
      credit.confidence <= 0.25, evenings, later,
  };
}

// Report the first changed priority separately. An initiative, even with an
// observed cost, cannot qualify as a performed dispatch or response in v1.
function initiative(seed: Seed, on: Arm, off: Arm) {
  for (const p of on.agenda) {
    const { actor, day } = p;
    const at = (a: Arm) => a.agenda.find(q => q.actor === actor && q.day === day);
    const base = at(off);
    if (!base || !same(base.prior, p.prior) || base.selected === p.selected || !p.lessons.length) continue;
    const isolated = replay(seed, true, { ignoreInitiativeAt: { actor, day } });
    if (at(isolated)?.selected !== base.selected) continue;
    for (const observation of p.lessons) {
      const credit = on.credits.find(c => c.observation === observation)!;
      const minus = replay(seed, true, { omitLesson: observation });
      if (!same(at(minus)?.prior, p.prior) || at(minus)?.selected !== base.selected ||
          !same(minus.credits.find(c => c.observation === observation), { ...credit, delta: 0, applied: "omitted" }) ||
          !same(prior(on, day), prior(minus, day))) continue;
      const dates = differentEvenings(on.evenings, off.evenings, day - 1, isolated.evenings, minus.evenings);
      const offer = (arm: Arm) => arm.credits.find(c => c.actor === actor && c.concern === credit.concern &&
        c.partner === credit.partner && c.day >= day && c.signal === "time-offered")?.day;
      const offerOn = offer(on), offerOff = offer(off);
      const timing = !offerOn || !offerOff || offer(isolated) !== offerOff || offer(minus) !== offerOff
        ? "unknown" : offerOn > offerOff ? "later" : offerOn < offerOff ? "earlier" : "unchanged";
      return { actor, day, observation, from: base.selected, to: p.selected, prior: p.prior, adjusted: p.adjusted,
        gap: p.prior[base.selected] - p.prior[p.selected], dates, offerOn, offerOff, timing };
    }
  }
}

function measure(seed: Seed) {
  const on = replay(seed, true), off = replay(seed, false);
  if (!same(off.path, play(seed, false).path)) throw Error("The learning-off control changed");
  const candidates = [...off.moves.values()].flatMap(m => {
    const margin = lead(m.choice.before, m.action);
    const effective = lead(m.ranked, m.action);
    if (m.choice.explore || m.lapse || Math.min(margin, effective) <= 1e-8 || Math.max(margin, effective) >= 0.4)
      return [];
    return [{ actor: m.choice.actor, day: m.choice.day, decision: m.choice.id, margin, effective }];
  });
  let matchedPicks = 0;
  const traces: NonNullable<ReturnType<typeof trace>>[] = [];
  for (const [id, move] of on.moves) {
    const base = off.moves.get(id);
    if (!matched(move, base)) continue;
    matchedPicks++;
    const { actor, day, situation, lessons } = move.choice;
    if (!lessons.length || move.action === base.action || same(move.act, base.act)) continue;
    const isolated = replay(seed, true, { ignorePreferencesAt: { actor, day } });
    if (!restores(isolated, move, base) || !same(prior(on, day), prior(isolated, day))) continue;
    for (const c of on.credits) {
      if (!c.delta || c.actor !== actor || c.concern !== situation || !lessons.includes(c.observation) ||
          c.decisionDay >= c.day || c.day >= day || c.route === "meeting") continue;
      const result = trace(seed, on, off, move, base, isolated, c);
      if (result) traces.push(result);
    }
  }
  const changed = differentEvenings(on.evenings, off.evenings);
  const credits = on.credits;
  // Retrospective only. A sender can see silence while a reader is already
  // checking. Keep the reader's private activity out of the rating above.
  const silentChecks = credits.flatMap(c => {
    if (c.signal !== "silence" || c.delta >= 0 || !c.partner) return [];
    const answer = on.path.steps.find(s => s.actor === c.partner && s.answer?.sender === c.actor &&
      s.answer.request === c.request && s.answer.kind === "hold" && s.day > c.decisionDay && s.day <= c.day);
    if (!answer) return [];
    return [{ actor: c.actor, reader: c.partner, checkedFrom: answer.day, silenceDay: c.day, observation: c.observation,
      changedExchange: traces.some(t => t.observation === c.observation) }];
  });
  const uncovered = [...on.moves.values()].flatMap(m => m.kind === "nextMove" ||
    credits.some(c => c.decision === m.choice.id) ? [] :
    [{ actor: m.choice.actor, day: m.choice.day, act: m.act.verb, reason: "No linked observation by day 30." }]);
  return { seed: seed.anchor, input: digest(seed), matchedPicks, candidates, credits, uncovered, traces, silentChecks,
    initiative: initiative(seed, on, off),
    changes: changed.map(day => ({ day, on: on.evenings.get(day) ?? null, off: off.evenings.get(day) ?? null })),
    original: traces.some(t => t.evenings.length > 0),
    passed: traces.some(t => t.gap.strict && t.evenings.length > 0) };
}

export function goalBenchmark() {
  const worlds = calendars.map(learningFixture);
  if (worlds.length !== 10 || digest(worlds) !== frozen) throw Error("Expected the original learning-v1 worlds");
  const rows = worlds.map(measure);
  const passing = rows.filter(r => r.passed).length;
  return { fixture: "learning-v1", fingerprint: frozen, judge: version, rows, required,
    original: rows.filter(r => r.original).length, passing, passed: passing >= required };
}
