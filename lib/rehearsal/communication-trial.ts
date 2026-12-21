// Offline only. Contacts are positions in the previously verified private
// cast. No new character data, choice overrides or desired endings in code.
import { createHash } from "node:crypto";
import { acknowledgmentTrial, thread } from "./acknowledgment-trial";
import { enact } from "./aftermath";
import type { CommunicationStudy, Habit } from "./communication";
import { prepareConsequences } from "./consequence-trial";
import { reviewedExchange } from "./exchange-trial";
import { pairedVerdict } from "./paired-findings";
import { comparableReport, opportunity } from "./relationship-trial";
import { pairedEdition } from "./retests";
import type { Run, Seed } from "./types";

type Inputs = Parameters<typeof acknowledgmentTrial>;
type Setup = {
  sender: number;
  contacts: { person: number; trust: number; habit: Habit }[];
};
const hash = (x: unknown) => createHash("sha256").update(JSON.stringify(x)).digest("hex");

export function communicationOpening(seed: Seed, actor: string, setup: Setup) {
  const rated = structuredClone(seed);
  const sender = rated.actors[setup.sender];
  if (
    !Number.isSafeInteger(setup.sender) ||
    !sender ||
    sender.id !== actor ||
    !Array.isArray(setup.contacts) ||
    setup.contacts.length !== 2
  )
    throw Error("Incorrect opening");
  const habits = new Map<string, Habit>();
  for (const { person, trust, habit } of setup.contacts) {
    const partner = rated.actors[person]?.id;
    if (
      !Number.isSafeInteger(person) ||
      !partner ||
      partner === actor ||
      sender.views.some((v) => v.partner === partner) ||
      !Number.isSafeInteger(trust) ||
      trust < 0 ||
      trust > 100 ||
      !(habit === "check_first" || habit === "update_early")
    )
      throw Error("Invalid or existing contact");
    sender.views.push({ partner, trust });
    habits.set(partner, habit);
  }
  return { rated, habits };
}

// Changing a view can stage new encounters. Reuse the original appraisal
// only if the actual lab evidence and all original judge inputs remain valid.
function checkEvidence(seed: Seed, parent: Inputs[0]) {
  const facts = (p: Inputs[0]["prepared"]) => [
    p.questions,
    p.openingHash,
    p.preflight,
    p.audit.calendar,
    p.audit.cases,
    p.audit.links,
  ];
  if (hash(facts(prepareConsequences(seed, parent.plan))) !== hash(facts(parent.prepared)))
    throw Error("Opening changed the original evidence");
}

// No summaries here. Compare the whole state, ignoring only the private
// communication choice for a single reader on the one request being tested.
export function communicationHistory(path: Run, reader: string, request: string, through = Infinity) {
  return hash([
    path.steps
      .filter((s) => s.day <= through)
      .map((s) => {
        if (s.actor !== reader || s.answer?.request !== request) return s;
        const { update, ...answer } = s.answer;
        return { ...s, answer };
      }),
    path.scenes.filter((s) => s.day <= through),
  ]);
}

function trace(path: Run, actor: string, request: string) {
  const events = thread(path, actor, request);
  const own = path.steps.filter((s) => s.actor === actor);
  const wait = own.find((s) => s.day === events.silence);
  const entry = own
    .flatMap((s) => s.viewChanges ?? [])
    .find((c) => c.request === request && c.kind === "waiting");
  return {
    ...events,
    dailyAlert: wait?.silence ?? null,
    unresolvedReading: entry?.reading?.impression ?? null,
    trustWhileWaiting: entry?.view.trust ?? null,
  };
}

function observe(seed: Seed, actor: string, original: string, index: number, updates: CommunicationStudy) {
  const walk = enact(seed, { paired: index, updates });
  const { path } = walk;
  const firstReader = path.steps.find((s) => s.actor === actor && s.dispatch?.request === original)?.dispatch
    ?.recipient;
  const result = opportunity(seed, walk, actor, pairedEdition(index), { paired: index, original });
  const cast = seed.actors.map((a) => a.id);
  const info = {
    pathHash: hash(path),
    firstReader: firstReader ? cast.indexOf(firstReader) : null,
    first: trace(path, actor, original),
  };
  if (!("match" in result) || !result.pairedDecision)
    return { path, result, info: { ...info, reason: result.reason ?? "no matched decision" } };
  const { request } = result.pairedDecision;
  const reader = result.recipient;
  const second = trace(path, actor, request);
  return {
    path,
    result,
    request,
    reader,
    firstReader,
    second,
    info: {
      ...info,
      kind: result.kind,
      received: result.delivered,
      reader: reader ? cast.indexOf(reader) : null,
      second,
    },
  };
}

type Observation = ReturnType<typeof observe>;

function compare(a: Observation, b: Observation, lost: (request: string) => Run) {
  if (
    pairedVerdict(a.result, b.result) !== "unchanged" ||
    !a.request ||
    a.request !== b.request ||
    !a.firstReader ||
    a.firstReader !== b.firstReader ||
    a.reader !== b.reader ||
    !a.second ||
    !b.second
  )
    return "unmatched";
  const { reader, request, second: x } = a;
  const y = b.second;
  if (!reader || reader !== a.firstReader) return "no return to reader";
  if (
    a.info.first.response !== "hold" ||
    b.info.first.response !== "hold" ||
    x.response !== "hold" ||
    y.response !== "hold"
  )
    return "no repeat check";
  const u = x.update?.communication,
    v = y.update?.communication;
  if (!u || !v) return "unknown habit";
  const day = x.responseDay;
  if (
    !day ||
    day !== y.responseDay ||
    u.draw !== v.draw ||
    u.habit !== v.habit ||
    u.demandDay !== v.demandDay ||
    communicationHistory(a.path, reader, request, day) !== communicationHistory(b.path, reader, request, day)
  )
    throw Error("Unmatched reader decision");
  const quiet = communicationHistory(b.path, reader, request);
  if (u.demandDay !== null && (u.demandDay !== a.info.first.followUpArrived || !a.info.first.demand))
    return "unrelated demand";
  if (x.update!.send === y.update!.send) {
    if (communicationHistory(a.path, reader, request) !== quiet)
      throw Error("Private reasoning changed the path");
    return u.demandDay === null ? "no earlier demand" : "unchanged";
  }
  if (!x.update!.send || u.demandDay === null) throw Error("Unexplained change");
  const blocked = lost(request);
  const original = blocked.steps.find((s) => s.actor === reader && s.answer?.request === request);
  if (
    hash(original?.answer?.update ?? null) !== hash(x.update) ||
    communicationHistory(blocked, reader, request) !== quiet
  )
    throw Error("Delivery control failed");
  if (!x.acknowledged) return "update undelivered by cutoff";
  if (y.acknowledged || x.acknowledged <= day) throw Error("Impossible delivery");
  // A different witnessed action must occur after the arrival opportunity.
  // A private hesitation or already-sent reminder is insufficient.
  if (
    y.followUpArrived &&
    y.followUp &&
    y.followUp >= x.acknowledged &&
    (!x.followUpArrived || x.demand !== y.demand || x.followUpArrived !== y.followUpArrived)
  )
    return "different follow-up received";
  return "changed update only";
}

export function communicationTrial(
  parent: Inputs[0],
  output: Inputs[1],
  paired: Inputs[2],
  acknowledgment: ReturnType<typeof acknowledgmentTrial>,
  setup: Setup,
) {
  const prior = acknowledgmentTrial(parent, output, paired);
  if (hash(prior) !== hash(acknowledgment)) throw Error("Prior comparison changed");
  const { seed, experience, actor, request } = reviewedExchange(parent);
  const { rated, habits } = communicationOpening(seed, actor, setup);
  checkEvidence(rated, parent);
  const full = { habits, applyPressure: true };
  const neutral = { habits, applyPressure: false };
  const controls = [true, false].flatMap((withRatings) =>
    output.controls.map(({ pressure, intervention }) => {
      const base: Seed = {
        ...(withRatings ? rated : seed),
        experience,
        emotionalFeedback: true,
        interpretSilence: true,
        relationshipLearning: true,
        ...(pressure && { afterSend: intervention }),
      };
      const prefix = (path: Run) =>
        hash([path.steps.filter((s) => s.day <= 20), path.scenes.filter((s) => s.day <= 20)]);
      const start = enact(base, { updates: full }).path;
      const opening = prefix(start);
      const off = prefix(enact({ ...base, relationshipLearning: false }, { updates: full }).path);
      const editions = Array.from({ length: 10 }, (_, index) => {
        const scenario = comparableReport(base, experience.subject, index, "paired");
        const a = observe(scenario, actor, request, index, neutral);
        const b = observe(scenario, actor, request, index, full);
        const c = observe({ ...scenario, relationshipLearning: false }, actor, request, index, full);
        if (prefix(a.path) !== opening || prefix(b.path) !== opening || prefix(c.path) !== off)
          throw Error("Second report changed the opening");
        const verdict = compare(
          a,
          b,
          (lostRequest) => enact(scenario, { paired: index, updates: { ...neutral, lostRequest } }).path,
        );
        return {
          index,
          verdict,
          vsMemoryOff: pairedVerdict(c.result, b.result),
          suppressed: a.info,
          active: b.info,
          memoryOff: c.info,
        };
      });
      return {
        withRatings,
        pressure,
        opening,
        earlyMeetings: start.scenes.filter((s) => s.day <= 8).length,
        editions,
      };
    }),
  );
  return { protocol: "communication-v1", previous: hash(prior), setupHash: hash(setup), controls };
}
