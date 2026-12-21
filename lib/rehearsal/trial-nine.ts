// Offline only. This runner consumes a verified archive. No HTTP or model calls.
// Each comparison starts from the identical predeclared opening and schedule.
import { createHash } from "node:crypto";
import { enact } from "./aftermath";
import { communicationOpening } from "./communication-trial";
import type { DemandStudy } from "./demand";
import { reviewedExchange } from "./exchange-trial";
import { interpretDraw } from "./graded-demand";
import { gradedPlan } from "./graded-preflight";
import { editions, GRADED_SIZE, GradedSample } from "./graded-sample";
import { comparableReport } from "./relationship-trial";
import { fictionalExtension, opportunity, repairWindow, visible } from "./repair-trial";
import { pairedEdition, thirdEdition } from "./retests";
import type { Run } from "./types";
import type { Priority } from "./undertaking";

type Archive = Parameters<typeof gradedPlan>[0];
type Row = ReturnType<typeof gradedPlan>["rows"][number];
const hash = (data: unknown) => createHash("sha256").update(JSON.stringify(data)).digest("hex");

export function prepareTrial(archive: Archive, priorities: Priority[]) {
  const { rows, result } = gradedPlan(archive);
  if (!result.ready || result.distinctKeys !== 3 * GRADED_SIZE || rows.length !== 100)
    throw Error("Ineligible opening");
  const { seed, experience, actor, request } = reviewedExchange(archive.parent);
  const { rated, habits } = communicationOpening(seed, actor, archive.setup);
  const intervention = archive.output.controls.find(c => c.pressure)?.intervention;
  if (!intervention || !rows.every(x => x.sender === actor && x.first === request))
    throw Error("Changed intervention");
  const ids = new Set(rated.actors.map(p => p.id));
  if (priorities.some(p => !ids.has(p.actor) || !p.source.trim() || !Number.isSafeInteger(p.day) ||
      p.day < 1 || !(p.weight > 0 && p.weight <= 100) || !["evidence","timeliness","candor"].includes(p.serves)))
    throw Error("Unbound priority");
  return {
    seed: { ...rated, experience, emotionalFeedback: true, interpretSilence: true, relationshipLearning: true },
    habits: [...habits], intervention, rows, priorities, preflight: result,
  };
}

export type TrialOpening = ReturnType<typeof prepareTrial>;
export const conditions = ["pressure", "calm", "half", "threeQuarters"] as const;
export type Condition = (typeof conditions)[number];
type Mode = "full" | "impactOff" | "repairOff" | "fadeOff" | "neither" | "uniform" |
  "frozen" | "actionsOff" | "learningOff" | "withoutApology" | "withoutLetter" |
  "loseSecond" | "loseThird" | "loseAck";

function world(opening: TrialOpening, cell: number) {
  const { second, third } = editions(cell);
  const { seed } = opening;
  const next = comparableReport(seed, seed.experience.subject, second, "paired");
  return fictionalExtension(next, seed.experience.subject, third);
}

export function trialWorld(opening: TrialOpening, cell: number) {
  if (!Number.isInteger(cell) || cell < 0 || cell >= 100) throw Error("Invalid comparison");
  const seed = world(opening, cell);
  const { reader, sender, first, second, third } = opening.rows[cell];
  const habits = new Map(opening.habits);
  const ed = editions(cell);
  const sample = (index: number) => {
    if (index % 100 !== cell) throw Error("Wrong report pair");
    return new GradedSample(index, reader, sender, second, third);
  };
  function run(graded: GradedSample, condition: Condition, mode: Mode, request?: string) {
    const stress = condition === "half" ? opening.preflight.hypothetical[0].stress :
      condition === "threeQuarters" ? opening.preflight.hypothetical[1].stress : undefined;
    const frozen = mode === "frozen";
    const response: DemandStudy = {
      personal: mode !== "uniform",
      fade: mode !== "fadeOff" && mode !== "neither",
      repair: mode !== "repairOff" && mode !== "neither",
      graded,
      ...(!frozen && { repairRule: "repair-v1", apologyPriorities: opening.priorities }),
      ...(stress !== undefined && { readingStress: { reader, sender, request: first, stress } }),
      ...(request && (mode === "withoutApology" || mode === "withoutLetter") && {
        followUpControl: { actor: sender, request, omit: mode === "withoutLetter" ? "letter" : "apology" },
      }),
    };
    return enact({
      ...seed, relationshipLearning: mode !== "learningOff",
      ...(condition !== "calm" && { afterSend: opening.intervention }),
    }, {
      paired: ed.second, extension: ed.third, learning: mode !== "actionsOff" && mode !== "learningOff",
      updates: {
        habits, applyPressure: mode !== "impactOff" && mode !== "loseSecond" && mode !== "learningOff", response,
        lostRequest: mode === "loseSecond" ? second : mode === "loseThird" ? third :
          mode === "loseAck" ? request : undefined,
      },
    });
  }
  return { seed, ed, sample, run, row: opening.rows[cell] };
}

type World = ReturnType<typeof trialWorld>;
type Walk = ReturnType<typeof enact>;
type Test = (sample: GradedSample) => boolean;

// Only three sites consume indexed draws. They choose a private reading,
// acceptance, or a yes/no update. They never change a numeric state directly.
// A cached path is usable only when ALL of those decisions are identical.
// Never reuse its raw draws as another index's evidence.
export function branchTests(path: Run, row: Row, sample: GradedSample): Test[] {
  const tests: Test[] = [];
  for (const s of path.steps) {
    const a = s.answer;
    const c = a?.update?.communication;
    const actor = s.actor;
    if (a && c && actor === row.reader && a.sender === row.sender &&
        (a.request === row.second || a.request === row.third)) {
      if (c.draw !== sample.update(actor, a.sender, a.request)) throw Error("Update draw changed");
      const send = a.update!.send;
      tests.push(x => (x.update(actor, a.sender, a.request)! < c.slots / 6) === send);
    }
    for (const r of s.receptions ?? []) {
      if (r.kind === "demand" && r.estimate) {
        if (r.estimate.draw !== sample.reading(actor, r.partner, r.request)) throw Error("Reading draw changed");
        const { doubt, need, repeated } = r.estimate;
        tests.push(x => interpretDraw({ doubt, need, repeated,
          draw: x.reading(actor, r.partner, r.request) }).reading === r.reading);
      } else if (r.kind !== "demand" && r.repair) {
        const { original, chance } = r.repair;
        if (r.repair.draw !== sample.repair(actor, r.partner, original, r.request))
          throw Error("Repair draw changed");
        if (r.repair.suppressed) {
          if (r.accepted) throw Error("Suppressed repair accepted");
          continue;
        }
        tests.push(x => (x.repair(actor, r.partner, original, r.request) < chance) === r.accepted);
      }
    }
  }
  return tests;
}

// Use the existing matched opportunity and delivery proof. Suppress only
// diagnostic raw draws in the private copy. The address and action stay fixed.
function facts(walk: Walk, w: World) {
  const { path } = walk;
  const { reader, sender, first, second, third } = w.row;
  for (const s of path.steps) {
    const c = s.answer?.update?.communication;
    if (c && s.actor === reader && s.answer?.sender === sender &&
        [second, third].includes(s.answer.request)) c.draw = 0;
  }
  const a = opportunity(walk, w.seed, sender, pairedEdition(w.ed.second), w.ed.second, w.ed.third);
  const b = opportunity(walk, w.seed, sender, thirdEdition(w.ed.third), w.ed.second, w.ed.third);
  const history = path.steps.filter(s => s.actor === reader).flatMap(s => s.receptions ?? [])
    .filter(r => r.partner === sender);
  const firstDemand = history.find(r => r.request === first && r.kind === "demand");
  const reading = firstDemand?.kind === "demand" ? firstDemand.reading : undefined;
  const repair = a && b ? repairWindow(history, first, a.day, b.day) : undefined;
  const attempts = (walk.apologies ?? []).filter(t => t.actor === sender && t.partner === reader &&
    t.earlier.request === first && a && b && t.day > a.day && t.day < b.day);
  const overture = repair && repair.kind !== "demand" ?
    { kind: repair.kind, accepted: repair.accepted, day: repair.day, request: repair.request } : undefined;
  const follow = path.steps.find(s => s.actor === sender && s.nextMove?.request === second &&
    s.nextMove.recipient === reader);
  const delivered = path.steps.filter(s => s.actor === reader).flatMap(s =>
    (s.notices ?? []).filter(m => m.from === sender).map(m =>
      ({ request: m.request, sent: m.sent, day: s.day, apology: !!m.apologyFor })));
  const apologyRequest = attempts.find(t => t.apologize)?.request;
  return {
    delivered, apologyRequest,
    a, b, reading, overture, attempted: attempts.length > 0, apology: attempts.some(t => t.apologize),
    explored: attempts.some(t => t.apologize && t.explore), follow: follow?.day,
    secondHash: visible(path, 30, second), thirdHash: visible(path, 50, third),
  };
}

type Facts = ReturnType<typeof facts>;
// Restore this index's own diagnostic draws before comparing arms.
function bindDraws(f: Facts, sample: GradedSample, row: Row) {
  function bind(p: Facts["a"]) {
    if (!p || p.info.draw === undefined) return p;
    const draw = sample.update(p.reader, row.sender, p.request);
    return draw === undefined ? p : { ...p, info: { ...p.info, draw } };
  }
  return { ...f, a: bind(f.a), b: bind(f.b) };
}

type Entries = { tests: Test[]; facts: Facts }[];
function matching(a: Facts["a"], b: Facts["a"], row: Row, stage: "second" | "third") {
  return !!(a && b && a.reader === row.reader && b.reader === a.reader && a.day === b.day &&
    a.request === row[stage] && b.request === a.request && a.proof === b.proof &&
    a.info.action === "hold" && b.info.action === "hold" &&
    a.info.sent !== undefined && b.info.sent !== undefined && a.info.draw === b.info.draw);
}

export function trialCounts() {
  return {
    runs: 0, received: 0, doubted: 0, eligibleSecond: 0, withheld: 0, eligibleOvertures: 0,
    accepted: 0, apologyOpportunities: 0, apologies: 0, exploratoryApologies: 0,
    eligibleThird: 0, restored: 0, afterWithheldAccepted: 0, complete: 0, apologyNecessary: 0,
    fullThirdSent: 0, offThirdSent: 0, fadeOnlyChanges: 0, noFadeRepairChanges: 0,
    uniformChanges: 0, oldRuleChanges: 0, actionLearningChanges: 0, allLearningChanges: 0,
    letterChanges: 0, apologyChanges: 0, unmatchedThird: 0,
  };
}
type Counts = ReturnType<typeof trialCounts>;
const status = (f: Facts) => [f.a, f.b].map(a =>
  a ? [a.reader, a.day, a.info.action, a.info.sent] : null);
const changed = (a: Facts, b: Facts) => JSON.stringify(status(a)) !== JSON.stringify(status(b));

function evaluate(w: World, condition: Condition) {
  const cache = new Map<string, Entries>();
  let fresh = 0;
  function index(i: number, bypass = false) {
    const sample = w.sample(i);
    const { row } = w;
    function read(mode: Mode, request?: string) {
      const key = JSON.stringify([mode, request]);
      const entries = cache.get(key) ?? [];
      if (!bypass) for (const branch of entries) if (branch.tests.every(ok => ok(sample))) return bindDraws(branch.facts, sample, row);
      const walk = w.run(sample, condition, mode, request);
      const tests = branchTests(walk.path, row, sample);
      if (!tests.every(ok => ok(sample))) throw Error("Unreproducible decision");
      const result = facts(walk, w);
      if (!bypass) {
        entries.push({ tests, facts: result });
        cache.set(key, entries);
      }
      fresh++;
      return bindDraws(result, sample, row);
    }
    const full = read("full"), off = read("impactOff"), blocked = read("repairOff");
    const timeOff = read("fadeOff"), neither = read("neither");
    const uniform = read("uniform"), frozen = read("frozen");
    const actionOff = read("actionsOff"), allOff = read("learningOff");
    const msg = full.overture;
    const target = msg?.request ?? full.apologyRequest ?? row.second;
    const plain = full.apologyRequest ? read("withoutApology", full.apologyRequest) : full;
    const absent = msg?.kind === "ack" ? read("loseAck", msg.request) :
      (msg || full.follow) ? read("withoutLetter", target) : full;
    if (msg && (absent.overture?.request === msg.request ||
        (msg.kind !== "ack" && absent.delivered.some(d => d.request === target))))
      throw Error("Letter removal failed");
    if (full.apologyRequest && !plain.delivered.some(d => d.request === full.apologyRequest && !d.apology &&
        full.delivered.some(m => m.request === d.request && m.sent === d.sent && m.day === d.day && m.apology)))
      throw Error("Mismatched plain question");
    const second = matching(full.a, off.a, row, "second");
    const third = matching(full.b, blocked.b, row, "third");
    const withheld = second && full.a?.info.sent === false && off.a?.info.sent === true &&
      !!off.a.info.arrived && off.a.info.arrived > off.a.day;
    const restored = third && full.b?.info.sent === true && blocked.b?.info.sent === false &&
      !!full.b.info.arrived && full.b.info.arrived > full.b.day;
    if (withheld && off.a) {
      const lost = read("loseSecond");
      // A lost update must be suppressed in the arm that decided to send.
      if (!lost.a?.info.sent || lost.secondHash !== full.secondHash)
        throw Error("Unisolated second delivery");
    }
    if (restored) {
      const lost = read("loseThird");
      if (!lost.b?.info.sent || lost.thirdHash !== blocked.thirdHash)
        throw Error("Unisolated third delivery");
    }
    const reading = full.reading;
    const firstTwo = reading === "doubted" && withheld;
    const three = firstTwo && !!msg?.accepted;
    const silent = (f: Facts) => f.b?.reader === row.reader && f.b.request === row.third &&
      f.b.day === full.b?.day && f.b.info.action === "hold" && f.b.info.draw === full.b.info.draw &&
      f.b.info.sent === false;
    const complete = three && restored && silent(absent);
    const c: Counts = {
      runs: 1, received: +!!reading, doubted: +(reading === "doubted"),
      eligibleSecond: +second, withheld: +firstTwo, eligibleOvertures: +!!msg,
      accepted: +!!msg?.accepted, afterWithheldAccepted: +three,
      apologyOpportunities: +full.attempted, apologies: +full.apology, exploratoryApologies: +full.explored,
      eligibleThird: +third, restored: +restored, complete: +complete,
      apologyNecessary: +(complete && msg?.kind === "apology" && full.apologyRequest === msg.request && silent(plain)),
      fullThirdSent: +(full.b?.info.sent === true), offThirdSent: +(blocked.b?.info.sent === true),
      fadeOnlyChanges: +changed(blocked, neither), noFadeRepairChanges: +changed(timeOff, neither),
      uniformChanges: +changed(full, uniform), oldRuleChanges: +changed(full, frozen),
      actionLearningChanges: +changed(full, actionOff), allLearningChanges: +changed(full, allOff),
      letterChanges: +changed(full, absent), apologyChanges: +changed(full, plain), unmatchedThird: +!third,
    };
    return { c, fingerprint: hash([full, off, blocked, plain, absent, timeOff, neither, uniform, frozen, actionOff, allOff]) };
  }
  return { index, fresh: () => fresh };
}

function add(into: Counts, other: Counts) {
  for (const k of Object.keys(into) as (keyof Counts)[]) into[k] += other[k];
}

export function runPair(opening: TrialOpening, cell: number) {
  const w = trialWorld(opening, cell);
  const summarized = conditions.map(condition => {
    const check = evaluate(w, condition);
    const tally = trialCounts(), chains: number[] = [];
    const ledger = createHash("sha256");
    let first: Counts | undefined;
    for (let i = cell; i < GRADED_SIZE; i += 100) {
      const result = check.index(i);
      if (i === cell) first = result.c;
      // Fixed position in every pair. Test the cache against an uncached replay.
      if (i === cell + 30000 && hash(result) !== hash(check.index(i, true))) throw Error("Cache mismatch");
      add(tally, result.c);
      if (result.c.complete) chains.push(i);
      ledger.update(JSON.stringify([i, result.c, result.fingerprint]));
    }
    return { condition, tally, chains, first, fresh: check.fresh(), ledger: ledger.digest("hex") };
  });
  return { cell, summarized };
}

export function combinePairs(pairs: ReturnType<typeof runPair>[]) {
  const ordered = [...pairs].sort((a, b) => a.cell - b.cell);
  if (ordered.length !== 100 || ordered.some((p, i) => p.cell !== i)) throw Error("Incomplete schedule");
  return conditions.map((condition, k) => {
    const tally = trialCounts(), chains: number[] = [];
    const rows = ordered.map(({ cell, summarized }) => {
      const row = summarized[k];
      if (row.condition !== condition || row.tally.runs !== Math.ceil((GRADED_SIZE - cell) / 100) ||
          row.chains.length !== row.tally.complete || row.chains.some(i => i % 100 !== cell || i >= GRADED_SIZE))
        throw Error("Incomplete cell");
      add(tally, row.tally);
      chains.push(...row.chains);
      return row;
    });
    if (tally.runs !== GRADED_SIZE || new Set(chains).size !== chains.length) throw Error("Incomplete trial");
    const earlier = new Set(chains.map(i => editions(i).second)).size;
    const later = new Set(chains.map(i => editions(i).third)).size;
    return {
      condition, primary: rows[0].first, tally, earlier, later,
      passed: earlier >= 2 && later >= 2, chains: chains.sort((a, b) => a - b),
      uncachedChecks: rows.length, ledger: hash(rows.map(r => r.ledger)),
    };
  });
}
