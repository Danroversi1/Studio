// Offline capacity check. Reconstruct the OLD schedule only. Never substitute
// a draw that fits a desired outcome or turn a candidate into a story event.
import { createHash } from "node:crypto";
import { enact } from "./aftermath";
import { communicationOpening } from "./communication-trial";
import { reviewedExchange } from "./exchange-trial";
import { priorPressure, readingOdds, supportBefore } from "./graded-demand";
import { editions, GRADED_PROTOCOL, GRADED_SIZE, GradedSample } from "./graded-sample";
import { comparableReport } from "./relationship-trial";
import { fictionalExtension, repairTrial } from "./repair-trial";
import { alertness } from "./silence";
import type { Actor, Run } from "./types";

type Archive = Parameters<typeof repairTrial>[0] & { repair: ReturnType<typeof repairTrial> };
type Schedule = { reader: string; sender: string; first: string; second: string; third: string };
const digest = (x: unknown) => createHash("sha256").update(JSON.stringify(x)).digest("hex");
const width = (age: number) => 2 ** (-age / 14) / 6;
const base = 2 / 6;
const secondWindow = width(15);
const thirdWindow = width(35);

export function availability(doubt: number) {
  if (!(doubt >= 0 && doubt <= 1)) throw Error("Invalid probability");
  const p = doubt * secondWindow * thirdWindow;
  // Chance of at least two windows. Additional edition, decision and
  // delivery conditions can only reduce the chance of a complete chain.
  const zero = Math.exp(GRADED_SIZE * Math.log1p(-p));
  return { expected: GRADED_SIZE * p, chanceOfTwoWindows: 1 - zero * (1 + (GRADED_SIZE * p) / (1 - p)) };
}

export function hasCapacity(count: number, second: number, third: number, uniqueKeys: number) {
  return count >= 2 && second >= 2 && third >= 2 && uniqueKeys === GRADED_SIZE * 3;
}

function held(path: Run, reader: string, sender: string, day: number) {
  const answer = path.steps.find(s => s.actor === reader && s.day === day)?.answer;
  const choice = answer?.update?.communication;
  if (
    answer?.kind !== "hold" || answer.sender !== sender || choice?.habit !== "check_first" ||
    choice.baseSlots !== 2 || choice.slots !== 2
  ) throw Error("Different opportunity or habit");
  const sent = path.steps.find(s =>
    s.actor === sender && s.day < day && s.dispatch?.request === answer.request && s.dispatch.recipient === reader
  );
  if (!sent || !path.steps.some(s =>
    s.actor === reader && s.day > sent.day && s.day < day &&
    s.inbox?.some(m => m.sender === sender && m.sent === sent.day && m.request === answer.request)
  )) throw Error("Unmatched request");
  return answer.request;
}

function context(path: Run, person: Actor, sender: string, first: string) {
  const reader = person.id;
  const step = path.steps.find(s => s.actor === reader && s.day === 11);
  const event = step?.receptions?.find(r => r.partner === sender && r.request === first);
  if (!step || event?.kind !== "demand" || event.day !== 11 || event.reading !== "open" ||
      !step.notices?.some(n => n.demand && n.request === first && n.from === sender && n.sent === 10) ||
      held(path, reader, sender, 10) !== first) throw Error("Different first exchange");
  const stress = step.silence?.before ?? step.stress;
  const { happiness } = step;
  if (alertness(person, stress, happiness) !== event.alert) throw Error("Different receipt state");
  const history = priorPressure(path, reader, sender, 11, true);
  const { example, asked } = supportBefore(path, reader, sender, 11);
  const probabilities = (score: number) =>
    readingOdds(alertness(person, score, happiness), history, event.trust, example || asked.size >= 2);
  const span = person.threshold - person.restStress;
  const scenarios = [stress, ...[0.5, 0.75].map(x => Math.round(person.restStress + span * x))];
  let largestStep = 0;
  for (let score = -100; score < 100; score++) {
    const step = probabilities(score + 1).doubt - probabilities(score).doubt;
    if (step < 0) throw Error("Non-monotone");
    largestStep = Math.max(largestStep, step);
  }
  return {
    stress, happiness, trust: event.trust, alert: event.alert, largestStep,
    scenarios: scenarios.map(score => ({ stress: score, ...probabilities(score) })),
    adjacent: [scenarios[2] - 1, scenarios[2]].map(score => ({ stress: score, ...probabilities(score) })),
  };
}

function schedule(input: Archive) {
  if (digest(repairTrial(input)) !== digest(input.repair)) throw Error("Archived replay changed");
  const { seed, experience, actor: sender, request: first } = reviewedExchange(input.parent);
  const { rated, habits } = communicationOpening(seed, sender, input.setup);
  const pressure = input.output.controls.find(c => c.pressure);
  if (!pressure?.intervention) throw Error("No pressure condition");
  const baseSeed = {
    ...rated, experience, emotionalFeedback: true, interpretSilence: true,
    relationshipLearning: true, afterSend: pressure.intervention,
  };
  let opening: ReturnType<typeof context> | undefined;
  const rows: Schedule[] = [];
  for (let third = 0; third < 10; third++) {
    for (let second = 0; second < 10; second++) {
      const next = comparableReport(baseSeed, experience.subject, second, "paired");
      const world = fictionalExtension(next, experience.subject, third);
      const { path } = enact(world, {
        paired: second, extension: third,
        updates: { habits, applyPressure: true, response: { personal: true, fade: true, repair: true } },
      });
      const reader = path.steps.find(s => s.actor === sender && s.dispatch?.request === first)?.dispatch?.recipient;
      const person = rated.actors.find(a => a.id === reader);
      if (!person || !reader || (rows.length && rows[0].reader !== reader)) throw Error("Different reader");
      const receipt = context(path, person, sender, first);
      if (opening && digest(opening) !== digest(receipt)) throw Error("Earlier state changed");
      opening = receipt;
      const secondId = held(path, reader, sender, 26);
      const thirdId = held(path, reader, sender, 46);
      if (new Set([first, secondId, thirdId]).size !== 3 ||
          (third && rows[second].second !== secondId) || (second && rows[third * 10].third !== thirdId))
        throw Error("Mismatched requests");
      rows.push({ reader, sender, first, second: secondId, third: thirdId });
    }
  }
  if (!opening || new Set(rows.map(r => r.second)).size !== 10 ||
      new Set(rows.map(r => r.third)).size !== 10) throw Error("Incomplete schedule");
  return { opening, rows };
}

export function gradedPlan(input: Archive) {
  const { opening, rows } = schedule(input);
  const keys = new Set<string>();
  const tally = opening.scenarios.map(s => ({
    ...s, candidates: 0, second: new Set<number>(), third: new Set<number>(),
  }));
  let overlap = 0;
  for (let i = 0; i < GRADED_SIZE; i++) {
    const ed = editions(i);
    const { reader, sender, first, second, third } = rows[ed.third * 10 + ed.second];
    const sample = new GradedSample(i, reader, sender, second, third);
    for (const key of sample.keys(first)) keys.add(key);
    const u = sample.reading(reader, sender, first);
    const a = sample.update(reader, sender, second)!;
    const b = sample.update(reader, sender, third)!;
    if (!(a >= base - secondWindow && a < base && b >= base - thirdWindow && b < base)) continue;
    overlap++;
    for (const s of tally) {
      if (u >= s.doubt) continue;
      s.candidates++;
      s.second.add(ed.second);
      s.third.add(ed.third);
    }
  }
  const scenarios = tally.map(s => ({
    stress: s.stress, doubt: s.doubt, need: s.need, candidates: s.candidates,
    distinctSecond: s.second.size, distinctThird: s.third.size, ...availability(s.doubt),
    enough: hasCapacity(s.candidates, s.second.size, s.third.size, keys.size),
  }));
  const result = {
    protocol: GRADED_PROTOCOL, status: "preflight only", scheduleVerified: rows.length,
    archive: digest(input.repair), triples: GRADED_SIZE, distinctKeys: keys.size, overlap,
    secondWindow, thirdWindow, largestStep: opening.largestStep, adjacent: opening.adjacent,
    observed: scenarios[0], hypothetical: scenarios.slice(1), ready: scenarios[0].enough,
  };
  return { rows, result };
}

export function gradedPreflight(input: Archive) {
  return gradedPlan(input).result;
}
