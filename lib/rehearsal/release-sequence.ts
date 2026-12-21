// Offline adapter. The frozen run supplies observed exchanges. New messages
// have a one-day transit and cannot cause a choice on the day of arrival.
import { decideUndertaking, type Opportunity, type Participant } from "./undertaking";
import { authorizedReport, observedReport, type ReportDelivery, type ReportDispatch } from "./report-delivery";
import {
  promiseReading, type PromiseClaim, type PromiseRecord, type PromiseThread, type PromiseUnsent,
} from "./promise-evidence";
import type { Run } from "./types";

export type ReviewResult = {
  release: string;
  request: string;
  completed: number;
  dispatch: ReportDispatch;
  permitted: readonly string[];
  mayShowNames: boolean;
  deliveries: readonly ReportDelivery[];
};

type Timing = { source: string; day: number; due: number };
export type ReleaseSetup = {
  thread: PromiseThread;
  lead: string;
  seed: string;
  situation: string;
  people: readonly Participant[];
  deadline: Timing & { origin: "actor" | "director" };
  // A separate hypothetical exercise may give only the lead a dated cue.
  // Keep this distinct from reports, and from a director-sent request.
  fictionalCue?: { actor: string; day: number; source: string };
  // Availability is frozen independently of any recommendation or promise.
  routes: { ask: boolean; advise: boolean; tell: boolean; relay: boolean };
  lost?: readonly ("ask" | "advise" | "tell" | "relay")[];
  result?: ReviewResult;
  workLog?: readonly PromiseUnsent[];
};

const date = (n: number) => Number.isSafeInteger(n) && n > 0;

// Call only on a chronological snapshot. The director can inspect the complete
// return value. Only each actor's own projection is usable as later evidence.
type NoDeadline = Omit<ReleaseSetup, "deadline" | "routes"> & {
  deadline?: undefined;
  routes: { ask: false; advise: false; tell: false; relay: false };
};

export function releaseSequence(path: Run, setup: ReleaseSetup | NoDeadline, beforeDay: number) {
  const { lead, routes, deadline, result } = setup;
  const { requester, checker, request, release } = setup.thread;
  const thread = { requester, checker, request, release };
  const invalidTiming = deadline
    ? !date(deadline.day) || !date(deadline.due) || !deadline.source.trim() ||
      !["actor", "director"].includes(deadline.origin) || deadline.day >= deadline.due
    : Object.values(routes).some(Boolean);
  if (!date(beforeDay) || invalidTiming ||
      new Set([requester, checker, lead]).size !== 3 ||
      ![requester, checker, lead, release, request].every(id => id && id.trim() === id))
    throw Error("Invalid release opening");
  const opening = { id: release, situation: setup.situation, seed: setup.seed };
  const own = (id: string) => path.steps.filter(s => s.actor === id && date(s.day) && s.day < beforeDay)
    .sort((a, b) => a.day - b.day);
  const reviews = own(checker);
  const requests = own(requester);
  const leads = own(lead);
  const trace: NonNullable<ReturnType<typeof decideUndertaking>>[] = [];
  const decide = (actor: string, recipient: string, day: number, offer: Opportunity) => {
    const matches = setup.people.filter(p => p.actor === actor && p.situation === setup.situation);
    if (matches.length > 1) throw Error("Ambiguous actor policy");
    if (!matches.length) return;
    // No private request identifier in the lead's draw. Their decision is
    // attached to their own dated deadline opportunity.
    const id = JSON.stringify([release, actor === lead ? deadline?.source : actor, day]);
    const decision = decideUndertaking({ ...opening, id }, matches[0], actor, recipient, day, offer);
    if (decision) trace.push(decision);
    return decision?.choice.on;
  };
  const delivered = (kind: NonNullable<ReleaseSetup["lost"]>[number], day: number) =>
    !setup.lost?.includes(kind) && day + 1 < beforeDay ? day + 1 : undefined;
  const idle = (s: Run["steps"][number]) =>
    !s.dispatch && !s.answer && !s.nextMove && !s.crossing && !s.cue && !s.inbox?.length &&
    !s.notices?.length && !s.feedback?.length && !s.labReplies?.length &&
    !path.scenes.some(x => x.day === s.day && (x.left === s.actor || x.right === s.actor));

  // No access to the private request, the promise or the other actor's priorities.
  // An autonomous approach requires a cue the lead actually encountered.
  let askDay: number | undefined;
  if (deadline && routes.ask && deadline.day < beforeDay) {
    if (deadline.origin === "director") askDay = deadline.day;
    else if (leads.some(s => s.day === deadline.day && (s.cue?.id === deadline.source ||
        (idle(s) && setup.fictionalCue?.actor === lead && setup.fictionalCue.source === deadline.source &&
         setup.fictionalCue.day === s.day)))) {
      const slot = leads.find(s => s.day > deadline.day && s.day + 2 <= deadline.due && idle(s));
      if (slot && decide(lead, requester, slot.day, { kind: "ask" }) === "confront") askDay = slot.day;
    }
  }
  const asked = askDay && delivered("ask", askDay);
  const records: PromiseRecord[] = [];
  const observations: (PromiseClaim | PromiseUnsent)[] = [];
  const send = requests.find(s => s.dispatch?.request === request &&
    s.dispatch.kind === "share" && s.dispatch.recipient === checker);
  const letter = send && reviews.find(s => s.day > send.day && s.inbox?.some(m =>
    m.request === request && m.sender === requester && m.sent === send.day));
  // An independently completed report is distinct from an initial comparison
  // or an acknowledgment. The dispatch and an arrival are separate facts.
  const hold = letter && reviews.find(s => s.day > letter.day && s.answer?.kind === "hold" &&
    s.answer.request === request && s.answer.sender === requester);
  const report = result?.dispatch;
  const completed = hold && result && result.request === request && result.release === release &&
    date(result.completed) && result.completed > hold.day && result.completed < beforeDay
    ? result.completed : undefined;
  const issued = completed && report && report.sender === checker && date(report.sent) &&
    report.sent >= completed && report.sent < beforeDay && report.id !== request && result &&
    authorizedReport(report, result.permitted, result.mayShowNames) ? report : undefined;
  const copy = issued && result && observedReport(issued, result.permitted, result.mayShowNames,
    result.deliveries, requester, beforeDay);
  if (issued && [...issued.to, ...issued.hidden].includes(requester))
    records.push({ ...thread, kind: "first-check-dispatch", day: issued.sent, to: requester });

  // Do not leak a failed delivery back to the requester. Their own promise
  // matters even if the checker never heard it. A request may go unanswered.
  let recommendation: number | undefined;
  let made = false;
  let pending = true;
  let awaitingCheck = false;
  for (const s of requests) {
    if (recommendation) break;
    if (s === send) {
      made = decide(requester, checker, s.day, { kind: "offer" }) === "verify";
      if (made && letter)
        records.push({ ...thread, kind: "promise", day: s.day, delivered: letter.day, to: checker });
      continue;
    }
    if (!pending || !asked || !deadline || !routes.advise || s.day <= asked || s.day > deadline.due || !idle(s)) continue;
    const complete = !!copy && copy.day < s.day;
    if (awaitingCheck && !complete) continue;
    const action = decide(requester, lead, s.day, { kind: "advise", promised: made, complete });
    if (action === "escalate") recommendation = s.day;
    awaitingCheck = !complete && action === "verify";
    pending = awaitingCheck;
  }

  // An issued recommendation isn't automatically known to the checker.
  // Only a directly delivered notice can carry proof of prior receipt.
  if (recommendation) {
    const ownDay = send && requests.find(s => s.day > recommendation && s.day > send.day && idle(s));
    if (routes.tell && ownDay && decide(requester, checker, ownDay.day, { kind: "tell" }) === "confront") {
      const arrival = delivered("tell", ownDay.day);
      if (arrival && letter && letter.day < arrival) {
        records.push({ ...thread, kind: "first-recommendation", day: recommendation, delivered: arrival, to: checker });
        if (copy && copy.day < ownDay.day)
          records.push({ ...thread, kind: "check-receipt", day: copy.day, delivered: arrival, to: checker });
      }
    }
    const heard = delivered("advise", recommendation);
    const relay = heard && leads.find(s => s.day > heard && idle(s));
    if (routes.relay && relay && decide(lead, checker, relay.day, { kind: "relay" }) === "confront") {
      const arrival = delivered("relay", relay.day);
      if (arrival && letter && letter.day < arrival)
        observations.push({ ...thread, kind: "claim", day: recommendation, from: lead,
          to: checker, sent: relay.day, delivered: arrival });
    }
  }
  // Never infer unfinished work from missing mail or a free calendar day.
  for (const r of setup.workLog ?? []) {
    if (hold && r.kind === "still-unsent" && r.observer === checker && r.requester === requester &&
        r.checker === checker && r.request === request && r.release === release &&
        date(r.day) && r.day > hold.day && r.day < beforeDay && reviews.some(s => s.day === r.day)) {
      observations.push({ ...thread, kind: "still-unsent", observer: checker, day: r.day });
    }
  }
  trace.sort((a,b) => a.choice.day - b.choice.day);
  records.sort((a,b) => a.day - b.day);
  return {
    trace,
    request: askDay && deadline ? { day: askDay, origin: deadline.origin, source: deadline.source } : undefined,
    recommendation,
    eligibleAdvice: trace.some(t => t.kind === "advise"),
    requester: { asked, promised: !!made, copy },
    checker: { started: hold?.day, completed, records, observations,
      reading: promiseReading(thread, records, observations, beforeDay) },
  };
}
