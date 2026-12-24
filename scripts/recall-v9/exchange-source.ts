// Offline only. Exercise the actual end-of-day producer on typed Steps. The
// saved Story Time projection has text and a path, not these structured joins.
import { exchangeReceipts, type ExchangeReceipt } from "../../lib/rehearsal/receipts";
import { endOfDay } from "../../lib/rehearsal/story-records";
import type { Cue, Letter, Step } from "../../lib/rehearsal/types";

type Scope = { project: string; branch: string };
export type StampedStep = Scope & { step: Step };
export type Cut = Scope & { observer: string; day: number; cast: readonly string[] };
type Tuple = {
  actor: string;
  action: string;
  object: string;
  interval: [number, number, number, number];
  polarity: "positive" | "negative";
  source: string;
};
type Unresolved = { unresolved: string };
type Claim = Tuple | Unresolved;
type Entry = {
  observer: string;
  statementDay: number;
  receivedBeat: number;
  actionDay: number;
  source: string;
  claim: Claim;
};
const dayNumber = (n: number) => Number.isSafeInteger(n) && n > 0 && n < Number.MAX_SAFE_INTEGER;
const validId = (id: string) => !!id && id.trim() === id;

// This function receives only the observer's rows. It cannot recover a
// partner's unseen decision, even when that decision is on the writer's path.
function claimFor(r: ExchangeReceipt, source: string, rows: Step[], cast: Set<string>): Claim {
  const { actor: me, request: object, actionDay, day } = r;
  const act = rows.find(s => s.day === actionDay);
  const today = rows.find(s => s.day === day);
  if (!act || !today || !validId(object) || !!act.dispatch === !!act.answer ||
      (act.dispatch ?? act.answer)?.request !== object) return { unresolved: "action-link" };
  const other = act.dispatch?.recipient ?? act.answer?.sender;
  if (other !== undefined && (other === me || !cast.has(other))) return { unresolved: "unknown-contact" };
  if (act.dispatch) {
    // A dispatch is the observer's own comparison for an exact report edition.
    if (!rows.some(s => s.day < actionDay && s.cue?.type === "Report" && s.cue.id.trim() &&
        JSON.stringify(["request", me, s.day, s.cue.id]) === object)) return { unresolved: "report-link" };
  } else {
    const letters = rows.filter(s => s.day < actionDay).flatMap(s =>
      (s.inbox ?? []).filter(m => m.request === object && m.sender === other && dayNumber(m.sent) && m.sent < s.day));
    if (!other || letters.length !== 1) return { unresolved: "letter-link" };
  }
  const positive = (actor: string, action: string, when: number): Tuple =>
    ({ actor, action, object, interval: [when, 0, when + 1, 0], polarity: "positive", source });
  switch (r.kind) {
    case "checked":
      // Spending time checking conveys no result of the check.
      if (act.answer?.kind === "hold") return positive(me, "paused-work-to-check", actionDay);
      if (act.dispatch?.kind === "audit") return positive(me, "audited-conditions", actionDay);
      return { unresolved: "check-link" };
    case "ask": {
      // In this protocol untagged feedback is an ask. An ack never is.
      const asks = (today.feedback ?? []).filter(m =>
        m.kind === undefined && m.from === other && m.request === object);
      if (!other || asks.length !== 1 || !dayNumber(asks[0].sent) ||
          asks[0].sent <= actionDay || asks[0].sent >= day) return { unresolved: "ambiguous-ask" };
      return positive(other, "asked-for-second-example", asks[0].sent);
    }
    case "silence":
      // The negative covers this observer's eligible deliveries after the
      // action through today's close. It says nothing about whether anyone sent.
      if (!other) return { unresolved: "missing-contact" };
      return { actor: me, action: "received-qualifying-reply-by-close", object,
        interval: [actionDay + 1, 0, day + 1, 0], polarity: "negative", source };
    case "discovery": {
      // The producer verified the same edition through another route. Keep
      // the original request as anchor. No claim of independent verification.
      const letters = today.inbox ?? [];
      if (letters.length !== 1 || !cast.has(letters[0].sender) || !dayNumber(letters[0].sent))
        return { unresolved: "ambiguous-copy" };
      return positive(me, "received-separate-copy-for", day);
    }
  }
}

// The caller supplies run-scoped origin rows, not a union of saved runs.
// A generation alone cannot distinguish a reset. Never use a naked receipt ID.
export function exchangeAtClose(cut: Cut, history: readonly StampedStep[]): Entry[] | Unresolved {
  const { project, branch, observer, day } = cut;
  const cast = new Set(cut.cast);
  if (!validId(project) || !/^run:[A-Za-z0-9._-]+$/.test(branch) || !dayNumber(day) ||
      !cast.has(observer) || cast.size !== cut.cast.length || !cut.cast.every(validId))
    return { unresolved: "invalid-scope" };
  const steps: Step[] = [];
  const seen = new Set<string>();
  for (const row of history) {
    const { step } = row;
    if (row.project !== project || row.branch !== branch) return { unresolved: "foreign-run" };
    if (!dayNumber(step.day)) return { unresolved: "invalid-day" };
    if (step.day > day) continue;
    const key = JSON.stringify([step.actor, step.day]);
    if (!cast.has(step.actor) || seen.has(key)) return { unresolved: "ambiguous-step" };
    seen.add(key);
    steps.push(step);
  }
  const own = steps.filter(s => s.actor === observer);
  const receipts = exchangeReceipts({ steps, scenes: [] }, new Map(), day);
  return receipts.filter(r => r.actor === observer).map(r => {
    const source = JSON.stringify([project, branch, r.day, r.id]);
    return { observer, statementDay: r.day, receivedBeat: endOfDay, actionDay: r.actionDay,
      source, claim: claimFor(r, source, own, cast) };
  });
}

// Synthetic fixtures. Expected values are specified from the scenario before
// reading any output, including the precise receipt address and both clocks.
const cast = ["A", "B", "C"];
const request = '["request","A",1,"ed-4"]';
const scope = { project: "demo", branch: "run:alpha" };
const report: Cue = {
  id: "ed-4", type: "Report", subject: "topic", title: "", date: "2026-01-01",
  reason: "", concern: "", effect: "uncertain", happiness: 0, stress: 0,
};
const copy = (sender: string, sent: number): Letter => ({
  sender, sent, request: JSON.stringify(["request", sender, 1, "ed-4"]), text: "", question: "",
});
const blank = { text: "", why: "" };
const feedback = { from: "B", request, sent: 4, text: "" };
type Example = { id: string; gold: Claim; prediction: Claim };

export function exchangeExamples(): Example[] {
  function scenario(id: string, observer: string, gold: Claim, arrange: (a: Step[], b: Step[]) => void): Example {
    const rows = cast.map(actor => [1, 2, 3, 4, 5].map((day): Step => ({
      actor, day, through: null, stress: 0, happiness: 0, shift: 0, burden: 0,
      response: "", changed: false, crossing: false, cue: day === 1 ? report : undefined,
    })));
    arrange(rows[0], rows[1]);
    const history = rows.flat().map(step => ({ ...scope, step }));
    if (id === "foreign-run") history[0].branch = "run:other";
    const result = exchangeAtClose({ ...scope, day: 5, observer, cast }, history);
    const prediction = !Array.isArray(result) ? result : result.length === 1
      ? result[0].claim : { unresolved: "receipt-count" };
    return { id: "exchange-" + id, gold, prediction };
  }
  const address = (reader: string, actionDay: number, kind: string) =>
    JSON.stringify(["demo", "run:alpha", 5, JSON.stringify(["exchange", reader, request, actionDay, kind])]);
  const send = (a: Step[]) => { a[1].dispatch = { kind: "share", recipient: "B", request, ...blank }; };
  return [
    scenario("audit", "A", { actor: "A", action: "audited-conditions", object: request,
      interval: [4, 0, 5, 0], polarity: "positive", source: address("A", 4, "checked") }, a => {
      a[3].dispatch = { kind: "audit", request, ...blank };
    }),
    scenario("hold", "B", { actor: "B", action: "paused-work-to-check", object: request,
      interval: [4, 0, 5, 0], polarity: "positive", source: address("B", 4, "checked") }, (a, b) => {
      send(a);
      b[2].inbox = [copy("A", 2)];
      b[3].answer = { kind: "hold", sender: "A", request, ...blank };
    }),
    scenario("ask", "A", { actor: "B", action: "asked-for-second-example", object: request,
      interval: [4, 0, 5, 0], polarity: "positive", source: address("A", 2, "ask") }, a => {
      send(a);
      a[4].feedback = [feedback];
    }),
    scenario("silence", "A", { actor: "A", action: "received-qualifying-reply-by-close", object: request,
      interval: [3, 0, 6, 0], polarity: "negative", source: address("A", 2, "silence") }, send),
    scenario("discovery", "A", { actor: "A", action: "received-separate-copy-for", object: request,
      interval: [5, 0, 6, 0], polarity: "positive", source: address("A", 2, "discovery") }, a => {
      a[1].dispatch = { kind: "wait", request, ...blank };
      a[4].inbox = [copy("C", 4)];
    }),
    scenario("two-asks", "A", { unresolved: "ambiguous-ask" }, a => {
      send(a);
      a[4].feedback = [feedback, { ...feedback, sent: 3 }];
    }),
    scenario("two-copies", "A", { unresolved: "ambiguous-copy" }, a => {
      a[1].dispatch = { kind: "withhold", request, ...blank };
      a[4].inbox = [copy("B", 4), copy("C", 4)];
    }),
    scenario("foreign-run", "A", { unresolved: "foreign-run" }, send),
  ];
}
