// A two-decision rehearsal. Only the executive's own delivered result can
// change the meaning of a designated, explicitly ambiguous commitment.
import { focusAt, perceivedRisk, type Commitment } from "./commitment-reading";
import { weighEvidence, recallRisk } from "./release-memory";
import { alertness } from "./silence";
import type { RiskReceipt } from "./known-risk";
import type { PressureInput, PressureOptions } from "./launch-pressure";
import {
  pressureDecision,
  type Executive,
  type ReleaseOpening,
  type settlePressure,
} from "./pressure-decision";
import { authorizes, learnRelease } from "./release-charter";

type Order = NonNullable<ReturnType<typeof pressureDecision>>;
type Notice = NonNullable<ReturnType<typeof settlePressure>["receipt"]> & { film: string; company: string };
type Earlier = { open: ReleaseOpening; decision: Order & { film: string; company: string }; notice?: Notice };
type Inbox = {
  film: string;
  priorities: readonly Commitment[];
  flexible: string;
  receipts: readonly RiskReceipt[];
  earlier?: Earlier;
};
export type Channels = { action: boolean; calibration: boolean; meaning: boolean };
const all: Channels = { action: true, calibration: true, meaning: true };
const round = (x: number) => Math.round(x * 1e9) / 1e9;

// Never inspect the old company's loss, a partner's opinion, or an
// unobserved outcome. Recheck the original signature before assigning credit.
function previous(inbox: Inbox, open: ReleaseOpening, actor: string) {
  const prior = inbox.earlier;
  if (!prior?.notice) return;
  const { open: then, decision, notice } = prior;
  const { gate } = open;
  if (
    notice.film !== inbox.film ||
    decision.film !== inbox.film ||
    notice.company !== gate.company ||
    decision.company !== gate.company ||
    then.gate.company !== gate.company ||
    decision.actor !== actor ||
    decision.file === gate.file ||
    decision.day !== then.gate.day ||
    decision.file !== then.gate.file ||
    decision.decision !== "exception" ||
    !decision.feasibility ||
    notice.day >= gate.day ||
    !authorizes(then.charter, then.gate, actor, "exception")
  )
    return;
  const action = learnRelease(then.aims, decision, notice, gate.day);
  if (!action) return;
  const condition = notice.condition;
  const loss = condition === "severe" ? 1 : condition === "defect" ? 1 / 6 : 0;
  const halfLife = condition === "severe" ? 120 : 14;
  const pull = round(0.8 * loss * 2 ** (-(gate.day - notice.day) / halfLife));
  const { risk, perceived } = decision.perspective;
  const discount = risk > 0 ? Math.min(0.35, Math.max(0, 1 - perceived / risk)) : 0;
  const correction = round(0.8 * loss * discount);
  const memory =
    condition === "clear" || !correction
      ? []
      : [
          {
            film: inbox.film,
            actor,
            company: gate.company,
            file: decision.file,
            received: notice.day,
            condition,
            correction,
          } as const,
        ];
  return { action, pull, memory, file: decision.file, day: notice.day, condition };
}

// Let a flexible source break a tie only while it is itself ranked first.
// Preserve missing sources, unrelated ties and director-fixed meanings.
function interpret(
  rows: readonly Commitment[],
  scope: { film: string; actor: string; day: number },
  flexible: string,
  strain: number,
  deadline: number,
  pull: number,
) {
  const top = focusAt(scope, rows);
  const included = rows.filter(
    (r) =>
      r.film === scope.film && r.actor === scope.actor && r.day < scope.day && top.sources.includes(r.source),
  );
  const latest = new Map(included.sort((a, b) => a.day - b.day).map((r) => [r.source, r.threat]));
  const others = new Set([...latest].filter(([s]) => s !== flexible).map(([, t]) => t));
  const active = latest.get(flexible) === "unmapped" && others.size <= 1 && !others.has("unmapped");
  const waiting = round(strain * deadline);
  const balance = round(waiting - pull);
  const threat = !active ? top.threat : balance > 0 ? "delay" : balance < 0 ? "action" : "neutral";
  // A faint lead cannot trigger a full-strength interpretation. Strain
  // limits the effect even when a remembered outcome is very salient.
  const strength = active ? Math.min(strain, Math.abs(balance)) : strain;
  const why = !active
    ? "Fixed or unresolved top priorities"
    : balance > 0
      ? "The deadline weighs more than remembered harm"
      : balance < 0
        ? "Remembered harm weighs more than the deadline"
        : "Neither reading has an edge";
  return { ...top, threat, active, waiting, pull, strength, why } as const;
}

export function serviceDecision(
  open: ReleaseOpening,
  reader: Executive,
  world: PressureInput,
  seed: string,
  inbox: Inbox,
  settings: PressureOptions = {},
  channels: Channels = all,
) {
  const { charter, gate } = open;
  const { film, flexible } = inbox;
  const actor = reader.id,
    day = gate.day;
  const { slip } = gate;
  if (actor !== charter.executive || !flexible.trim()) throw Error("Invalid release reader");
  if (slip.recipient !== actor || slip.received > day || !slip.threatens || day > gate.deadline) return;
  const clock = slip.lostDays / (slip.lostDays + gate.deadline - day);
  const strain = alertness(reader, reader.stress, reader.happiness);
  const earlier = previous(inbox, open, actor);
  const scope = { film, actor, day };
  const lens = (pull: number) => interpret(inbox.priorities, scope, flexible, strain, clock, pull);
  const original = lens(0);
  const focus = channels.meaning && earlier?.pull ? lens(earlier.pull) : original;
  const evidence = weighEvidence({ actor, film, gate, safetyOfficer: charter.safety }, inbox.receipts);
  const memory = recallRisk(
    { ...scope, company: gate.company, file: gate.file },
    day,
    channels.calibration && earlier ? earlier.memory : [],
  );
  // One incident cannot be two independent votes for danger. Compare the
  // two readings of the same evidence and use the larger correction once.
  const calibrated = perceivedRisk(evidence.risk, original.threat, original.strength, memory.correction);
  const reinterpreted = perceivedRisk(evidence.risk, focus.threat, focus.strength, 0);
  const perceived = Math.max(calibrated, reinterpreted);
  const change = channels.action && earlier ? earlier.action.delta : 0;
  const aims = change
    ? {
        ...open.aims,
        prior: {
          ...open.aims.prior,
          escalate: round(Math.max(-1, Math.min(1, open.aims.prior.escalate! + change))),
        },
      }
    : open.aims;
  const choice = pressureDecision({ ...open, aims }, reader, world, seed, {
    saturation: settings.saturation ?? 3,
    halfLife: settings.halfLife ?? 14,
    forecastWeight: settings.forecastWeight ?? 0.5,
    motivated: false,
    risk: perceived,
  });
  if (!choice) return;
  return {
    ...choice,
    film,
    company: gate.company,
    perspective: { ...choice.perspective, risk: evidence.risk },
    assessment: {
      focus,
      clock,
      strain,
      evidence,
      calibrated,
      reinterpreted,
      correction: memory.correction,
      change,
      source:
        earlier && (channels.action || channels.calibration || channels.meaning)
          ? { day: earlier.day, file: earlier.file, condition: earlier.condition }
          : null,
    },
  };
}
