// A fictional exercise only. Roles do not grant privileges. The exercise
// supplies a signed slip, a frozen charter and a single reader's calendar.
import { movement, probe, type Values } from "./learning";
import type { LaunchCalendar } from "./launch-calendar";
export type Charter = {
  company: string;
  executive: string;
  science: string;
  safety: string;
  reports: readonly { person: string; manager: string }[];
  approve: string;
  stop: string;
  exception: string | null;
};
type Signature = { by: string; day: number; file: string };
export type Gate = {
  company: string;
  file: string;
  deadline: number;
  day: number;
  slip: Signature & { received: number; recipient: string; threatens: boolean; lostDays: number };
  safety?: Signature & { verdict: "stop" | "clear" };
  ready?: Signature;
};
export type Ledger = { runwayDays: number; reputation: number };
export type Mandate = {
  prior: Values;
  competition: number;
  control: number;
  evidence: number;
  service: number;
};
type Action = "verify" | "confront" | "escalate";
type Mode = "back-delay" | "demand-fix" | "exception";
const modes: Record<Action, Mode> = { verify: "back-delay", confront: "demand-fix", escalate: "exception" };
const valid = (n: number) => Number.isSafeInteger(n) && n > 0;
function inspect(c: Charter, g: Gate) {
  const roles = [c.executive, c.science, c.safety];
  if (
    !c.company.trim() ||
    new Set(roles).size !== 3 ||
    roles.some((r) => !r.trim()) ||
    c.approve !== c.executive ||
    c.stop !== c.safety ||
    (c.exception !== null && c.exception !== c.executive) ||
    c.reports.length !== 2 ||
    ![c.science, c.safety].every((person) =>
      c.reports.some((r) => r.person === person && r.manager === c.executive),
    ) ||
    c.company !== g.company ||
    !g.file.trim() ||
    !valid(g.day) ||
    !valid(g.deadline)
  )
    throw Error("Invalid release charter");
  const dated = (s: Signature, by: string) =>
    s.by === by && s.file === g.file && valid(s.day) && s.day <= g.day;
  if (
    (g.ready && !dated(g.ready, c.science)) ||
    (g.safety && (!dated(g.safety, c.safety) || !["clear", "stop"].includes(g.safety.verdict)))
  )
    throw Error("Invalid release record");
  return {
    ready: !!g.ready,
    stopped: g.safety?.verdict === "stop",
    passed: g.safety?.verdict === "clear",
    dated,
  };
}
// Only this function can authorize the fictional release. No automated
// recommendation, escalation, job title or late review substitutes for it.
export function authorizes(c: Charter, g: Gate, actor: string, mode: "ordinary" | "exception") {
  const status = inspect(c, g);
  return (
    actor === c.approve &&
    status.ready &&
    !status.stopped &&
    (mode === "ordinary" ? status.passed : mode === "exception" && c.exception === actor && !status.passed)
  );
}
const round = (n: number) => Math.round(n * 1e9) / 1e9;
export function decideRelease(
  c: Charter,
  g: Gate,
  balance: Ledger,
  aims: Mandate,
  calendar: LaunchCalendar,
  seed: string,
  options: { pressure: boolean; cycle: number },
) {
  const status = inspect(c, g),
    s = g.slip;
  if (
    !status.dated(s, c.science) ||
    s.recipient !== c.executive ||
    !s.threatens ||
    !valid(s.received) ||
    s.received < s.day ||
    s.received > g.day ||
    !valid(s.lostDays) ||
    g.day > g.deadline ||
    (status.passed && status.ready)
  )
    return;
  const { competition, control, evidence, service, prior } = aims;
  if (
    ![competition, control, evidence, service].every((n) => n > 0 && n <= 100) ||
    ![prior.verify, prior.confront, prior.escalate].every(
      (n) => n !== undefined && Number.isFinite(n) && Math.abs(n) <= 1,
    ) ||
    !valid(options.cycle) ||
    !valid(balance.runwayDays) ||
    !Number.isInteger(balance.reputation) ||
    balance.reputation < 0 ||
    balance.reputation > 100 ||
    calendar.gap !== calendar.confirmed.length ||
    calendar.confirmed.some((l) => l.day > g.day)
  )
    throw Error("Invalid decision inputs");
  const gap = calendar.gap;
  // One full competitive cycle consumes one timeliness bonus for each day
  // of deferral. The same competition weight prices the loss of time.
  const urgency = options.pressure ? Math.min(1, gap / options.cycle) : 0;
  const delay = (competition * urgency) / 400;
  const feasibility = authorizes(c, g, c.executive, "exception");
  const scores: Values = {
    verify: round(prior.verify! + control / 400 - 2 * delay),
    confront: round(prior.confront! + evidence / 400 - delay),
    ...(feasibility ? { escalate: round(prior.escalate! + competition / 400) } : {}),
  };
  const pick = probe(
    { actor: c.executive, day: g.day, id: g.file, situation: "release-window" },
    seed,
    scores,
    [],
  );
  const action = pick.on as Action;
  const ordered = Object.values(scores).sort((a, b) => b - a);
  const ledger = {
    runwayDays: Math.max(0, balance.runwayDays - s.lostDays),
    reputation: balance.reputation,
    gap,
  };
  return {
    actor: c.executive,
    file: g.file,
    day: g.day,
    decision: modes[action],
    action,
    draw: pick.draw,
    explore: pick.explore,
    margin: round(ordered[0] - ordered[1]),
    scores,
    feasibility,
    urgency,
    delay,
    ledger,
    due: action === "confront" ? g.day + 1 : null,
    revisit: action === "verify" ? g.day + 2 : null,
    released: action === "escalate" && feasibility,
    reason: {
      slipDay: s.day,
      deadline: g.deadline,
      missingSafety: !status.passed,
      blocked: status.stopped,
      ready: status.ready,
      competition,
      control,
      evidence,
      comparable: calendar.confirmed.map((l) => l.day),
    },
  };
}
type Order = NonNullable<ReturnType<typeof decideRelease>>;
export type Condition = "clear" | "defect" | "severe";
// Director-only world calculation. Never pass a latent condition into
// decideRelease. Holding work for review does not promise eventual success.
export function settle(order: Order, condition: Condition, through: number, copy = true) {
  if (!valid(through) || through < order.day || !["clear", "defect", "severe"].includes(condition))
    throw Error("Invalid close");
  const ledger = { ...order.ledger };
  if (!order.released) return { ledger };
  ledger.gap = Math.max(0, ledger.gap - 1);
  const day = order.day + 4;
  if (through < day) return { ledger };
  const loss = condition === "severe" ? 30 : condition === "defect" ? 5 : 0;
  ledger.runwayDays = Math.max(0, ledger.runwayDays - loss);
  ledger.reputation = Math.max(0, ledger.reputation - loss);
  return { ledger, ...(copy ? { receipt: { day, file: order.file, actor: order.actor, condition } } : {}) };
}
export function learnRelease(
  aims: Mandate,
  order: Order,
  receipt: ReturnType<typeof settle>["receipt"],
  day: number,
) {
  if (
    !receipt ||
    !["clear", "defect", "severe"].includes(receipt.condition) ||
    !order.released ||
    order.action !== "escalate" ||
    receipt.file !== order.file ||
    receipt.actor !== order.actor ||
    receipt.day !== order.day + 4 ||
    day <= receipt.day ||
    !valid(day)
  )
    return;
  // A verified launch is progress on competition. A reported failure
  // conflicts with service and retaining control. No news earns nothing.
  const fault = receipt.condition === "clear" ? 0 : receipt.condition === "defect" ? 0.5 : 1;
  const reward = round(
    (aims.competition - fault * (aims.control + aims.service)) /
      (aims.competition + aims.control + aims.service),
  );
  const before = aims.prior.escalate!;
  const after = movement(before, reward, 0.8, 0);
  return { received: receipt.day, reward, before, after, delta: round(after - before) };
}
