// Offline adapter for one signed release and its next review. No gate,
// recommendation or board vote can stand in for a personal approval.
import { serviceDecision, type Channels } from "./service-reading";
import { authorizes } from "./release-charter";
import { pressureDecision } from "./pressure-decision";
import { perceivedRisk } from "./commitment-reading";
type Args = Parameters<typeof serviceDecision>;
type Exception = NonNullable<Args[4]["earlier"]>;
type Notice = NonNullable<Exception["notice"]>;
type Signature = Pick<Notice, "film" | "company" | "actor" | "day" | "file">;
export type PersonalApproval = { route: "personal" | "board" } & (
  | ({ kind: "exception" } & Exception)
  | {
      kind: "ordinary";
      open: Args[0];
      signed: Signature;
      shipped?: Signature & { approvalDay: number };
      notice?: Notice;
    }
);
type Inbox = Omit<Args[4], "earlier"> & { approval?: PersonalApproval };
type Ordinary = Extract<PersonalApproval, { kind: "ordinary" }>;
const round = (n: number) => Math.round(n * 1e9) / 1e9;
const valid = (d: number) => Number.isSafeInteger(d) && d > 0;
const enabled: Channels = { action: true, calibration: true, meaning: true };

function ordinaryReceipt(record: Ordinary, current: Args[0], film: string, actor: string) {
  const {
    open: { charter, gate },
    route,
    signed,
    shipped,
    notice,
  } = record;
  const matches = (s: Signature) =>
    s.film === film &&
    s.actor === actor &&
    s.company === gate.company &&
    s.file === gate.file &&
    valid(s.day);
  if (
    route !== "personal" ||
    !signed ||
    !shipped ||
    !notice ||
    current.gate.company !== gate.company ||
    current.gate.file === gate.file ||
    !matches(signed) ||
    !matches(shipped) ||
    !matches(notice) ||
    signed.day !== gate.day ||
    shipped.approvalDay !== signed.day ||
    shipped.day < signed.day ||
    notice.day !== shipped.day + 4 ||
    notice.day >= current.gate.day ||
    !["clear", "defect", "severe"].includes(notice.condition) ||
    !authorizes(charter, gate, actor, "ordinary")
  )
    return;
  return { file: notice.file, day: notice.day, condition: notice.condition };
}

// "Clear" is an explicit post-release result, never the absence of a
// complaint or the signature that let a product ship. The 0.10 strength
// and half weight on ordinary approvals are hypotheses for this exercise.
export function approvalDecision(
  open: Args[0],
  reader: Args[1],
  world: Args[2],
  seed: string,
  inbox: Inbox,
  settings: Args[5] = {},
  channels: Channels = enabled,
) {
  const { film, flexible, priorities, receipts, approval } = inbox;
  const earlier = approval?.route === "personal" && approval.kind === "exception" ? approval : undefined;
  const base = serviceDecision(
    open,
    reader,
    world,
    seed,
    { film, flexible, priorities, receipts, earlier },
    settings,
    channels,
  );
  if (!base) return;
  const a = base.assessment;
  const regular =
    approval?.kind === "ordinary" && channels.meaning
      ? ordinaryReceipt(approval, open, film, reader.id)
      : undefined;
  const source = regular ?? a.source;
  const factor = regular ? 0.5 : 1;
  const age = source ? open.gate.day - source.day : 0;
  const success =
    channels.meaning && source?.condition === "clear" ? round(factor * 0.1 * 2 ** (-age / 14)) : 0;
  const harm =
    regular && regular.condition !== "clear"
      ? round(
          factor *
            0.8 *
            (regular.condition === "severe" ? 1 : 1 / 6) *
            2 ** (-age / (regular.condition === "severe" ? 120 : 14)),
        )
      : a.focus.pull;
  // Both sides share a 0..1 scale. Never spend the urgency from the
  // rival calendar here. Only the internal deadline and strain enter.
  const delivery = round(Math.min(1, a.focus.waiting + success));
  const balance = round(delivery - harm);
  const inputs = {
    active: a.focus.active,
    deadline: a.clock,
    strain: a.strain,
    waiting: a.focus.waiting,
    success,
    delivery,
    harm,
    balance,
    kind: source ? approval!.kind : null,
  };
  if (!a.focus.active || (!success && !regular)) return { ...base, inputs };
  const threat: typeof a.focus.threat = balance > 0 ? "delay" : balance < 0 ? "action" : "neutral";
  const strength = Math.min(a.strain, Math.abs(balance));
  const focus = {
    ...a.focus,
    threat,
    strength,
    pull: harm,
    why:
      balance === 0
        ? "Neither reading has an edge"
        : balance < 0
          ? "Remembered harm outweighs waiting"
          : success
            ? "The clear outcome favors earlier delivery"
            : "Waiting outweighs remembered harm",
  };
  // Historical harm on an exception still uses the frozen comparison
  // above. An ordinary approval earns no exception credit. A clear result
  // has no harm calibration, so the old one-sided maximum cannot apply.
  const risk = perceivedRisk(a.evidence.risk, threat, strength, 0);
  const aims = a.change
    ? {
        ...open.aims,
        prior: {
          ...open.aims.prior,
          escalate: round(Math.max(-1, Math.min(1, open.aims.prior.escalate! + a.change))),
        },
      }
    : open.aims;
  const order = pressureDecision({ ...open, aims }, reader, world, seed, {
    saturation: settings.saturation ?? 3,
    halfLife: settings.halfLife ?? 14,
    forecastWeight: settings.forecastWeight ?? 0.5,
    risk,
    motivated: false,
  });
  if (
    !order ||
    order.draw !== base.draw ||
    order.feasibility !== base.feasibility ||
    order.delay !== base.delay
  )
    throw Error("Unmatched approval replay");
  return {
    ...order,
    company: base.company,
    film,
    inputs,
    perspective: { ...order.perspective, risk: a.evidence.risk },
    assessment: { ...a, focus, source, reinterpreted: risk },
  };
}
