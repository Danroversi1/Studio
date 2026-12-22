// Private replay only. No new sources, profile writes or provider calls.
import { createHash } from "node:crypto";
import type { Reception } from "./demand";
import { enact } from "./aftermath";
import { thread } from "./acknowledgment-trial";
import { communicationTrial, communicationOpening } from "./communication-trial";
import type { CommunicationStudy } from "./communication";
import { reviewedExchange } from "./exchange-trial";
import { comparableReport } from "./relationship-trial";
import { pairedEdition, thirdEdition } from "./retests";
import { rehearsalRetests } from "./retest-schedule";
import type { Run, Seed, Step } from "./types";

type Source = Parameters<typeof communicationTrial>;
type Walk = ReturnType<typeof enact>;
const hash = (x: unknown) => createHash("sha256").update(JSON.stringify(x)).digest("hex");
const shift = (date: string) =>
  new Date(Date.parse(date + "T00:00:00Z") + 40 * 86400000).toISOString().slice(0, 10);

// Never extend a data retrieval cutoff. The new end date belongs only to
// this copy of an already frozen month and its one fictional comparison.
export function fictionalExtension(input: Seed, original: string, index: number) {
  const id = thirdEdition(index);
  const copy = structuredClone(input);
  const seen = new Set<string>();
  for (const e of input.exposures) {
    if (!Number.isSafeInteger(e.day) || e.day < 1 || e.day > 30 || (e.through && e.through > input.today))
      throw Error("Unfrozen exposure");
    for (const c of e.cues) {
      if (c.id === id || c.subject === id || (c.recorded && c.recorded > input.today))
        throw Error("Future or duplicate source");
      if (c.id !== original) continue;
      if (
        input.day !== 1 ||
        e.day < 1 ||
        e.day > 10 ||
        !e.through ||
        c.type !== "Report" ||
        !c.angle ||
        c.date > e.through ||
        seen.has(e.actor)
      )
        throw Error("Invalid original exposure");
      seen.add(e.actor);
      const through = shift(e.through);
      if (through > copy.today) copy.today = through;
      copy.exposures.push({
        actor: e.actor,
        day: e.day + 40,
        through,
        coverage: false,
        surveys: [],
        cues: [
          {
            id,
            subject: id,
            date: shift(c.date),
            concern: c.concern,
            type: "Report",
            angle: c.angle,
            effect: c.effect,
            title: "Fictional third monitoring comparison",
            reason: "Simulated follow-up. Outcome unknown.",
            stress: 0,
            happiness: 0,
          },
        ],
      });
    }
  }
  if (!seen.size) throw Error("No prior exposure");
  return copy;
}

function prefix(path: Run, day: number) {
  return { steps: path.steps.filter((s) => s.day <= day), scenes: path.scenes.filter((s) => s.day <= day) };
}

function originalMonth(path: Run) {
  const p = structuredClone(prefix(path, 30));
  for (const s of p.steps) {
    delete s.receptions;
    for (const n of s.notices ?? []) delete n.gentle;
  }
  return hash(p);
}

// A private interpretation or a different probability isn't an action.
// Keep the draw and the actual send, except at the one delivery being isolated.
export function visible(path: Run, day: number, omit?: string) {
  const { steps, scenes } = prefix(path, day);
  return hash([
    steps.map((s) => {
      const { receptions, answer, ...rest } = s;
      if (!answer) return rest;
      const { request, kind, sender, update, text } = answer;
      return {
        ...rest,
        answer: {
          request,
          kind,
          sender,
          text,
          draw: update?.communication?.draw,
          send: request === omit ? undefined : update?.send,
        },
      };
    }),
    scenes,
  ]);
}

export function opportunity(walk: Walk, seed: Seed, actor: string, subject: string, second: number, third: number) {
  const { path } = walk;
  const lab = rehearsalRetests(seed, path, second, third).find((c) => c.subject === subject);
  const request = lab?.requests.find((r) => r.actor === actor)?.id;
  const evidence = lab?.deliveries.find((r) => r.request === request && r.actor === actor);
  if (
    !lab ||
    !request ||
    !evidence ||
    !path.steps.some(
      (s) =>
        s.actor === actor &&
        s.day === evidence.day &&
        s.labReplies?.some((l) => l.request === request && l.text === evidence.text),
    )
  )
    return;
  const send = path.steps.find(
    (s) => s.actor === actor && s.dispatch?.request === request && s.day > evidence.day,
  );
  const reader = send?.dispatch?.recipient;
  if (!send || !reader) return;
  const letter = path.steps.find(
    (s) =>
      s.actor === reader &&
      s.day > send.day &&
      s.inbox?.some((m) => m.sender === actor && m.request === request && m.sent === send.day),
  );
  if (!letter) return;
  const act = walk.actions.find(
    (a) =>
      a.step.actor === reader &&
      a.request === request &&
      a.step.day > letter.day &&
      a.step.answer?.sender === actor &&
      a.step.answer.request === request,
  );
  if (!act) return;
  const { step, pick } = act;
  const answer = step.answer!;
  const { draw, slots } = answer.update?.communication ?? {};
  const trace = thread(path, actor, request);
  const proof = hash([
    lab,
    request,
    evidence,
    reader,
    step.day,
    step.stress,
    step.happiness,
    step.goal,
    act.fact,
    pick.values,
    pick.seed,
    pick.route,
    pick.situation,
    visible(path, step.day - 1),
  ]);
  return {
    reader,
    request,
    proof,
    day: step.day,
    info: {
      reader: seed.actors.findIndex((a) => a.id === reader),
      day: step.day,
      action: answer.kind,
      draw,
      slots,
      sent: answer.update?.send,
      arrived: trace.acknowledged,
      followUpArrived: trace.followUpArrived,
      demand: trace.demand,
    },
  };
}

// History is directed to one partner. An acknowledgment is on a new
// outgoing request and cannot share the second incoming request ID.
export function repairWindow(history: Reception[], first: string, secondDay: number, thirdDay: number) {
  const original = history.find((r) => r.kind === "demand" && r.request === first);
  if (!original || original.day >= secondDay || secondDay >= thirdDay) return;
  const later = history.filter(
    (r) => r.partner === original.partner && r.day > original.day && r.day < thirdDay,
  );
  if (later.some((r) => r.kind === "demand" || (r.accepted && r.day <= secondDay))) return;
  const attempts = later.filter(
    (r) => r.kind !== "demand" && r.originalDay === original.day && r.day > secondDay,
  );
  return attempts.find((r) => r.kind !== "demand" && r.accepted) ?? attempts[0];
}

function observe(
  seed: Seed,
  actor: string,
  first: string,
  second: number,
  third: number,
  updates: CommunicationStudy,
) {
  const replay = (lostRequest?: string) =>
    enact(seed, { paired: second, extension: third, updates: { ...updates, lostRequest } });
  const walk = replay();
  const { path } = walk;
  const firstStep = path.steps.find((s) => s.actor === actor && s.dispatch?.request === first);
  const reader = firstStep?.dispatch?.recipient;
  const history = path.steps
    .filter((s) => s.actor === reader)
    .flatMap((s) => s.receptions ?? [])
    .filter((r) => r.partner === actor);
  const demand = history.find((r) => r.kind === "demand" && r.request === first);
  const a = opportunity(walk, seed, actor, pairedEdition(second), second, third);
  const b = opportunity(walk, seed, actor, thirdEdition(third), second, third);
  const repair = a && b ? repairWindow(history, first, a.day, b.day) : undefined;
  const record = {
    firstReader: seed.actors.findIndex((p) => p.id === reader),
    demand:
      demand?.kind === "demand"
        ? {
            day: demand.day,
            reading: demand.reading,
            reason: demand.reason,
            alert: demand.alert,
            trust: demand.trust,
          }
        : null,
    repair:
      repair && repair.kind !== "demand"
        ? { day: repair.day, kind: repair.kind, accepted: repair.accepted }
        : null,
    second: a?.info ?? null,
  };
  return { reader, a, b, replay, path, record, repair };
}

type Arm = ReturnType<typeof observe>;
function contrast(active: Arm, control: Arm, stage: "a" | "b") {
  const one = active[stage],
    two = control[stage];
  if (!one || !two) return "unavailable";
  if (one.reader !== active.reader || two.reader !== control.reader) return "other reader";
  if (one.proof !== two.proof) return "different history";
  const x = one.info,
    y = two.info;
  if (x.action !== y.action) return "different science decision";
  if (x.action !== "hold") return "no check";
  if (x.draw === undefined || x.draw !== y.draw || x.sent === undefined || y.sent === undefined)
    return "unmatched draw";
  if (x.sent === y.sent) return "unchanged";
  const sending = x.sent ? active : control;
  const quiet = x.sent ? control : active;
  const sent = sending[stage]!;
  if (!sent.info.arrived || sent.info.arrived <= sent.day) return "not delivered";
  const lost = sending.replay(sent.request).path;
  const original = lost.steps.find((s) => s.actor === sent.reader && s.answer?.request === sent.request);
  const limit = stage === "a" ? 30 : 50;
  if (
    !original?.answer?.update?.send ||
    original.answer.update.communication?.draw !== x.draw ||
    visible(lost, limit, sent.request) !== visible(quiet.path, limit, sent.request)
  )
    throw Error("Lost update did not explain the change");
  return x.sent ? "update restored" : "update withheld";
}

const modes = {
  full: [true, true, true],
  noRepair: [true, true, false],
  noFade: [true, false, true],
  neither: [true, false, false],
  uniform: [false, true, true],
  uniformNoRepair: [false, true, false],
  uniformNoFade: [false, false, true],
  legacy: [false, false, false],
  noImpact: [true, true, true],
} as const;
type Mode = keyof typeof modes;
const keys = Object.keys(modes) as Mode[];

function compare(arms: Record<Mode, Arm>, second: number, third: number) {
  const { full, noRepair, noFade, neither, uniform, legacy, noImpact, uniformNoFade, uniformNoRepair } = arms;
  const initial = contrast(full, noImpact, "a");
  const repair = contrast(full, noRepair, "b");
  const event = full.repair;
  const chain =
    initial === "update withheld" &&
    repair === "update restored" &&
    full.record.demand?.reading === "doubted" &&
    !!event &&
    event.kind !== "demand" &&
    event.accepted &&
    !!full.a &&
    event.day > full.a.day &&
    !!full.b &&
    event.day < full.b.day;
  return {
    second,
    third,
    chain,
    initial,
    repair,
    uniformTimeOnly: contrast(uniformNoRepair, legacy, "b"),
    noFadeRepair: contrast(noFade, neither, "b"),
    timeOnly: contrast(noRepair, neither, "b"),
    reading: contrast(full, uniform, "a"),
    uniformRepair: contrast(uniform, uniformNoRepair, "b"),
    uniformNoFadeRepair: contrast(uniformNoFade, legacy, "b"),
    thirdActions: Object.fromEntries(keys.map((key) => [key, arms[key].b?.info ?? null])),
    fingerprints: hash(keys.map((k) => arms[k].path)),
  };
}

export function repairTrial(input: {
  parent: Source[0];
  output: Source[1];
  paired: Source[2];
  acknowledgment: Source[3];
  setup: Source[4];
  communication: ReturnType<typeof communicationTrial>;
}) {
  const { parent, output, paired, acknowledgment, setup, communication } = input;
  const prior = communicationTrial(parent, output, paired, acknowledgment, setup);
  if (hash(prior) !== hash(communication)) throw Error("Previous communication study changed");
  const { seed, experience, actor, request } = reviewedExchange(parent);
  const { rated, habits } = communicationOpening(seed, actor, setup);
  const groups = output.controls.map(({ pressure, intervention }) => {
    const previous = prior.controls.find((c) => c.withRatings && c.pressure === pressure)!;
    const base = {
      ...rated,
      experience,
      emotionalFeedback: true,
      interpretSilence: true,
      relationshipLearning: true,
      ...(pressure && { afterSend: intervention }),
    };
    const editions = previous.editions.map(({ index, active }) => {
      const start = comparableReport(base, experience.subject, index, "paired");
      let expected: string | undefined;
      let opening: Record<string, Arm["record"]> = {};
      const outcomes = Array.from({ length: 10 }, (_, third) => {
        const scenario = fictionalExtension(start, experience.subject, third);
        const arms = {} as Record<Mode, Arm>;
        for (const mode of keys) {
          const [personal, fade, repair] = modes[mode];
          arms[mode] = observe(scenario, actor, request, index, third, {
            habits,
            applyPressure: mode !== "noImpact",
            response: { personal, fade, repair },
          });
        }
        if (originalMonth(arms.legacy.path) !== active.pathHash) throw Error("Legacy month changed");
        const prefixHash = hash(keys.map((k) => prefix(arms[k].path, 40)));
        if (!third) {
          expected = prefixHash;
          opening = Object.fromEntries(keys.map((k) => [k, arms[k].record]));
        } else if (prefixHash !== expected) throw Error("Later edition affected earlier history");
        return compare(arms, index, third);
      });
      return { index, opening, outcomes };
    });
    const chains = editions.flatMap((e) => e.outcomes).filter((row) => row.chain);
    return {
      pressure,
      passed: new Set(chains.map((c) => c.second)).size >= 2 && new Set(chains.map((c) => c.third)).size >= 2,
      editions,
    };
  });
  return {
    protocol: "relationship-repair-v1",
    previous: hash(prior),
    primary: groups.find((g) => g.pressure)!.editions[0].outcomes[0],
    groups,
  };
}
