// Offline follow-up only. The decision sees the reader's inbox. The outcome
// arrives later, through the same personal receipt as the action update.
import { knownRisk, type RiskReceipt } from "./known-risk";
import { focusAt, perceivedRisk, type Commitment } from "./commitment-reading";
import { pressureDecision, settlePressure, type Executive, type ReleaseOpening } from "./pressure-decision";
import type { PressureInput, PressureOptions } from "./launch-pressure";
import { alertness } from "./silence";
import { learnRelease } from "./release-charter";

const round = (v: number) => Math.round(v * 1e9) / 1e9;
const valid = (d: number) => Number.isSafeInteger(d) && d > 0;
type Scope = { film: string; company: string; actor: string; file: string };
export type Memory = Scope & { received: number; condition: "defect" | "severe"; correction: number };
type Notice = NonNullable<ReturnType<typeof settlePressure>["receipt"]> & { film: string; company: string };
type Order = NonNullable<ReturnType<typeof pressureDecision>>;
type Inbox = {
  film: string;
  receipts: readonly RiskReceipt[];
  priorities: readonly Commitment[];
  memory?: readonly Memory[];
};
type Settings = PressureOptions & { symmetric?: boolean; severeHalfLife?: 90 | 120 | 180 };

// A status update about an unfinished check has half the weight of a
// reported hazard. Do this after revision handling, before final clipping.
// An independent completed test has its own channel and retains its weight.
export function weighEvidence(
  scope: Parameters<typeof knownRisk>[0],
  receipts: readonly RiskReceipt[],
  symmetric = false,
) {
  const e = knownRisk(scope, receipts);
  if (symmetric || e.gate !== "pending") return e;
  let change = 0;
  const trace = e.trace.map((r) => {
    if (r.kind !== "report" || r.signal !== "reassurance") return r;
    change -= r.contribution / 2;
    return { ...r, contribution: round(r.contribution / 2) };
  });
  const total = e.risk - e.adjustment + change;
  const risk = round(Math.min(1, Math.max(0, total)));
  return { ...e, risk, trace, adjustment: round(risk - total) };
}

// Share a receipt day budget across files. The most serious correction
// goes first. A later report cannot rewrite an earlier day's allocation.
const cap = { defect: (0.35 * 0.8) / 6, severe: 0.35 * 0.8 };
export function recallRisk(
  scope: Scope,
  day: number,
  memory: readonly Memory[],
  severeHalfLife: 90 | 120 | 180 = 120,
) {
  if (!valid(day) || ![90, 120, 180].includes(severeHalfLife)) throw Error("Invalid recall");
  const seen = new Set<string>(),
    used = new Map<number, number>(),
    minor = new Map<number, number>();
  const trace = [];
  const applicable = memory
    .filter(
      (m) =>
        m.actor === scope.actor &&
        m.film === scope.film &&
        m.company === scope.company &&
        m.received < day &&
        m.file !== scope.file,
    )
    .sort(
      (a, b) =>
        a.received - b.received ||
        Number(b.condition === "severe") - Number(a.condition === "severe") ||
        a.file.localeCompare(b.file),
    );
  for (const m of applicable) {
    if (
      !valid(m.received) ||
      !m.file.trim() ||
      seen.has(m.file) ||
      !Object.hasOwn(cap, m.condition) ||
      !(m.correction > 0 && m.correction <= round(cap[m.condition]))
    )
      throw Error("Invalid personal memory");
    seen.add(m.file);
    const spent = used.get(m.received) ?? 0;
    const defects = minor.get(m.received) ?? 0;
    const available = m.condition === "defect" ? round(cap.defect) - defects : round(cap.severe);
    const applied = round(Math.max(0, Math.min(round(cap.severe) - spent, available, m.correction)));
    if (m.condition === "defect") minor.set(m.received, round(defects + applied));
    used.set(m.received, round(applied + spent));
    const halfLife = m.condition === "defect" ? 14 : severeHalfLife;
    const retained = round(applied * 2 ** (-(day - m.received) / halfLife));
    trace.push({ file: m.file, received: m.received, condition: m.condition, applied, halfLife, retained });
  }
  return {
    correction: round(
      Math.min(
        0.35,
        trace.reduce((sum, m) => sum + m.retained, 0),
      ),
    ),
    trace,
  };
}

export function reconsider(
  open: ReleaseOpening,
  reader: Executive,
  world: PressureInput,
  seed: string,
  inbox: Inbox,
  settings: Settings = {},
) {
  const { film } = inbox,
    { gate, charter } = open;
  const scope = { film, actor: reader.id, company: gate.company, file: gate.file };
  const evidence = weighEvidence(
    { film, actor: reader.id, gate, safetyOfficer: charter.safety },
    inbox.receipts,
    settings.symmetric,
  );
  const focus = focusAt({ film, actor: reader.id, day: gate.day }, inbox.priorities);
  const memory = recallRisk(scope, gate.day, inbox.memory ?? [], settings.severeHalfLife);
  const strain = alertness(reader, reader.stress, reader.happiness);
  const perceived = perceivedRisk(evidence.risk, focus.threat, strain, memory.correction);
  const { symmetric, severeHalfLife, ...pressure } = settings;
  const order = pressureDecision(open, reader, world, seed, {
    ...pressure,
    motivated: false,
    risk: perceived,
  });
  if (!order) return;
  return {
    ...order,
    perspective: { ...order.perspective, risk: evidence.risk },
    assessment: { ...scope, focus, evidence, memory, strain, perceived },
  };
}

// Accept the immutable prior trial's signed decision or this version.
// The same signed exception and the same notice must justify both targets.
type Historical = Order & {
  reading: { film: string; company: string; actor: string; day: number; coefficient: number };
};
type Current = NonNullable<ReturnType<typeof reconsider>>;
export function learnFromRelease(
  open: ReleaseOpening,
  order: Historical | Current,
  notice: Notice | undefined,
  day: number,
) {
  const previous = "reading" in order;
  const scope = previous ? order.reading : order.assessment;
  if (
    !notice ||
    scope.company !== open.gate.company ||
    notice.film !== scope.film ||
    notice.company !== scope.company ||
    scope.actor !== order.actor ||
    order.actor !== open.charter.executive ||
    order.file !== open.gate.file ||
    order.day !== open.gate.day ||
    !order.feasibility ||
    (previous ? order.reading.day !== order.day : order.assessment.file !== order.file)
  )
    return;
  const action = learnRelease(open.aims, order, notice, day);
  if (!action) return;
  const { risk, perceived, strain } = order.perspective;
  const remaining = previous
    ? order.reading.coefficient
    : Math.max(0, 0.35 - order.assessment.memory.correction);
  if (notice.condition === "clear" || perceived >= risk || !strain || !remaining) return { action };
  // The fixed charter charges 5 versus 30 days for these outcomes. Transfer
  // 80% confidence times that relative loss to the discount actually used.
  const correction = round(
    Math.min(remaining * strain, 0.35) * 0.8 * (notice.condition === "severe" ? 1 : 1 / 6),
  );
  if (!correction) return { action };
  const memory: Memory = {
    film: notice.film,
    company: notice.company,
    actor: order.actor,
    file: order.file,
    received: notice.day,
    condition: notice.condition,
    correction,
  };
  return { action, memory };
}
