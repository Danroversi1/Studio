// Offline, local estimates. Keep observations and interpretations separate.
// No text or private state from a correspondent is used to infer their motive.
import type { GradedSample } from "./graded-sample";
import {
  interpretDraw, priorPressure, readingOdds, repairChance, supportBefore, type Estimate, type Overture,
} from "./graded-demand";
import { viewBefore } from "./exchange-memory";
import { alertness } from "./silence";
import type { Actor, Run, Step } from "./types";

export type DemandStudy = {
  personal: boolean;
  fade: boolean;
  repair: boolean;
  graded?: GradedSample;
  // Offline sensitivity only. Vary the interpretation of this receipt and
  // leave actual mood, later acceptance and all other actors unchanged.
  readingStress?: { reader: string; sender: string; request: string; stress: number };
  // Omit to reproduce either archived acceptance comparator.
  repairRule?: "repair-v1";
  apologyPriorities?: readonly import("./undertaking").Priority[];
  followUpControl?: { actor: string; request: string; omit: "apology" | "letter" };
};
type Reading = "doubted" | "needed" | "open" | "uniform";
export type Reception = {
  day: number;
  partner: string;
  request: string;
  alert: number;
  trust: number | null;
} & (
  | { kind: "demand"; reading: Reading; reason: string; estimate?: Estimate }
  | {
      kind: Overture;
      originalDay: number;
      accepted: boolean;
      repair?: { original: string; chance: number; draw: number; suppressed: boolean };
    }
);

// The underlying history is append-only. Only the most recent demand can
// be active. A repair never raises trust and never revives older pressure.
function last(path: Run, reader: string, partner: string, day: number, exceptRequest?: string) {
  let demand: (Reception & { kind: "demand" }) | undefined;
  let restored = 0;
  for (const s of path.steps) {
    if (s.actor !== reader || s.day >= day || !s.receptions) continue;
    for (const item of s.receptions) {
      if (item.partner !== partner || item.day !== s.day) continue;
      if (item.kind === "demand") {
        if (item.request !== exceptRequest && (!demand || demand.day < item.day)) demand = item;
      } else if (item.accepted && item.originalDay < item.day)
        restored = Math.max(restored, item.originalDay);
    }
  }
  return demand && restored < demand.day ? demand : undefined;
}

export function demandEffect(
  path: Run,
  reader: string,
  partner: string,
  day: number,
  study: DemandStudy,
  exceptRequest?: string,
) {
  const prior = last(path, reader, partner, day, exceptRequest);
  if (!prior || prior.reading === "open") return 0;
  const remaining = study.fade ? Math.pow(0.5, (day - prior.day) / 14) : 1;
  return prior.reading === "needed" ? remaining : -remaining;
}

function interpret(
  path: Run,
  reader: string,
  partner: string,
  day: number,
  trust: number | null,
  alert: number,
  request: string,
  study: DemandStudy,
): { reading: Reading; reason: string; estimate?: Estimate } {
  if (!study.personal) return { reading: "uniform", reason: "Uniform pressure control." };
  if (study.graded) {
    const { example, asked } = supportBefore(path, reader, partner, day);
    const repeated = priorPressure(path, reader, partner, day, study.fade);
    const odds = readingOdds(alert, repeated, trust, example || asked.size >= 2);
    return interpretDraw({ ...odds, draw: study.graded.reading(reader, partner, request) });
  }
  if (alert >= 0.75)
    return { reading: "doubted", reason: "At this level of strain the demand feels like doubt." };
  if (trust !== null && trust < 50)
    return { reading: "doubted", reason: "I already had reservations about relying on this person." };
  if (demandEffect(path, reader, partner, day, study) < 0)
    return { reading: "doubted", reason: "An earlier demand still weighs on me." };
  if (alert < 0.4) {
    const { example, asked } = supportBefore(path, reader, partner, day);
    if ((trust !== null && trust >= 60) || example || asked.size >= 2)
      return {
        reading: "needed",
        reason: example
          ? "They have shared evidence with me before."
          : asked.size >= 2
            ? "I have seen them seek help more than once."
            : "I trust them enough to hear a request for help.",
      };
  }
  return { reading: "open", reason: "An urgent request alone does not tell me why they sent it." };
}

export function repairSample(study: DemandStudy) {
  if (!study.repairRule) return;
  if (!study.graded) throw Error("Missing graded repair sample");
  return study.graded;
}

export function recordDemand(person: Actor, path: Run, today: Step, study: DemandStudy) {
  const { actor, day } = today;
  if (person.id !== actor) throw Error("Wrong reader");
  if (!today.notices?.length && !today.feedback?.length) return;
  const alert = alertness(person, today.silence?.before ?? today.stress, today.happiness);
  const own = path.steps.filter((s) => s.actor === actor && s.day < day);
  function observation(partner: string, request: string) {
    const trust =
      viewBefore(path, actor, partner, day)?.view.trust ??
      person.views.find((v) => v.partner === partner)?.trust ??
      null;
    return { partner, request, day, alert, trust };
  }
  function add(r: Reception) {
    if (
      r.partner === actor ||
      today.receptions?.some((x) => x.partner === r.partner && x.request === r.request)
    )
      return;
    (today.receptions ??= []).push(r);
  }
  for (const { from, request, sent, demand } of today.notices ?? []) {
    if (
      !demand ||
      sent >= day ||
      !today.viewChanges?.some(
        (c) => c.day === day && c.kind === "pressure" && c.partner === from && c.request === request,
      )
    )
      continue;
    const entry = observation(from, request);
    const contrast = study.graded && study.readingStress;
    if (contrast?.reader === actor && contrast.sender === from && contrast.request === request) {
      if (!Number.isSafeInteger(contrast.stress) || Math.abs(contrast.stress) > 100)
        throw Error("Invalid sensitivity score");
      entry.alert = alertness(person, contrast.stress, today.happiness);
    }
    add({ ...entry, kind: "demand", ...interpret(path, actor, from, day, entry.trust, entry.alert, request, study) });
  }
  const sample = repairSample(study);
  if (!sample && !study.repair) return;
  const candidates: (Reception & { kind: Overture })[] = [];
  for (const item of [...(today.notices ?? []), ...(today.feedback ?? [])]) {
    const { from, request, sent } = item;
    const earlier = last(path, actor, from, day);
    if (
      !earlier ||
      earlier.reading === "open" ||
      earlier.reading === "needed" ||
      earlier.request === request ||
      !Number.isSafeInteger(sent) ||
      sent <= earlier.day ||
      sent >= day
    )
      continue;
    const held = own.filter((s) => s.day > earlier.day);
    const ack = "kind" in item && item.kind === "ack";
    let kind: Overture = ack ? "ack" : "gentle";
    if (ack) {
      if (
        !today.viewChanges?.some(
          (c) => c.day === day && c.kind === "ack" && c.partner === from && c.request === request,
        ) ||
        !held.some((s) => s.dispatch?.request === request && s.dispatch.recipient === from && s.day < sent)
      )
        continue;
    } else {
      if (!("gentle" in item) || !item.gentle || item.demand) continue;
      if (item.apologyFor) {
        const link = item.apologyFor;
        if (!sample || link.request !== earlier.request || !Number.isSafeInteger(link.sent) ||
            !own.some(s => s.day === earlier.day && s.notices?.some(n =>
              n.demand && n.from === from && n.request === link.request && n.sent === link.sent)))
          continue;
        kind = "apology";
      }
      const arrival = held.find(
        (s) =>
          s.day < sent &&
          s.inbox?.some(
            (m) => m.request === request && m.sender === from && m.sent > earlier.day && m.sent < s.day,
          ),
      );
      if (
        !arrival ||
        !held.some(
          (s) =>
            s.day > arrival.day &&
            s.answer?.kind === "hold" &&
            s.answer.sender === from &&
            s.answer.request === request,
        )
      )
        continue;
    }
    // Replaying the same considerate message on another day cannot turn
    // a rejected overture into a new one. A simultaneous demand wins.
    if (
      own.some((s) => s.receptions?.some((r) => r.partner === from && r.request === request)) ||
      today.receptions?.some((r) => r.partner === from && r.kind === "demand")
    )
      continue;
    const entry = observation(from, request);
    if (!sample) {
      // Keep both the archived study and the frozen preflight comparator.
      add({
        ...entry, kind, originalDay: earlier.day,
        accepted: alert < 0.4 && (entry.trust === null || entry.trust >= 50),
      });
      continue;
    }
    const chance = repairChance(kind, alert, entry.trust);
    const draw = sample.repair(actor, from, earlier.request, request);
    candidates.push({
      ...entry, kind, originalDay: earlier.day, accepted: study.repair && draw < chance,
      repair: { original: earlier.request, chance, draw, suppressed: !study.repair },
    });
  }
  // One chance per partner today. Select by specificity, never by success.
  const order = { apology: 0, gentle: 1, ack: 2 };
  candidates.sort((a, b) => order[a.kind] - order[b.kind] || a.request.localeCompare(b.request));
  for (const item of candidates) {
    if (!today.receptions?.some(r => r.partner === item.partner)) add(item);
  }
}
