// Offline only. Keep evidence, personal interpretation, business cost and
// permission separate. Nothing here assigns concern direction by actor name.
import { knownRisk, type RiskReceipt } from "./known-risk";
import { alertness } from "./silence";
import { pressureDecision, settlePressure, type Executive, type ReleaseOpening } from "./pressure-decision";
import type { PressureInput, PressureOptions } from "./launch-pressure";
import { learnRelease } from "./release-charter";

export type Focus = "competition" | "safety";
export type ConcernSignal = {
  film: string;
  company: string;
  actor: string;
  source: string;
  day: number;
  focus: Focus;
  intensity: number;
};
export type Calibration = {
  film: string;
  company: string;
  actor: string;
  file: string;
  received: number;
  before: number;
  after: number;
  delta: number;
};
type RecordBook = {
  film: string;
  receipts: readonly RiskReceipt[];
  concerns: readonly ConcernSignal[];
  memory?: readonly Calibration[];
};
export type ReadingOptions = PressureOptions & {
  strength?: number;
  floor?: number;
  pressure?: boolean;
  bias?: boolean;
  service?: boolean;
};
const round = (x: number) => Math.round(x * 1e9) / 1e9;
const bounded = (x: number) => Number.isFinite(x) && x >= 0 && x <= 1;
const dated = (x: number) => Number.isSafeInteger(x) && x > 0;
export const defaults = { strength: 0.35, floor: 0.3 } as const;

export function readThreat(
  open: ReleaseOpening,
  person: Executive,
  book: RecordBook,
  options: ReadingOptions = {},
) {
  const { gate, charter } = open;
  const { film } = book;
  const { strength = defaults.strength, floor = defaults.floor } = options;
  const actor = person.id;
  if (
    !bounded(strength) ||
    !bounded(floor) ||
    !film.trim() ||
    !actor.trim() ||
    person.threshold <= person.restStress ||
    ![person.stress, person.happiness, person.threshold, person.restStress, person.restHappiness].every(
      (v) => Number.isFinite(v) && Math.abs(v) <= 100,
    )
  )
    throw Error("Invalid perspective");
  const evidence = knownRisk({ film, actor, gate, safetyOfficer: charter.safety }, book.receipts);
  const own = (r: ConcernSignal | Calibration) =>
    r.film === film && r.actor === actor && r.company === gate.company;
  // A concern's latest earlier intensity replaces its older state. Empty
  // and tied priorities are neutral. The business signal never sets this.
  const latest = new Map<string, ConcernSignal>();
  for (const c of book.concerns.filter((c) => own(c) && c.day < gate.day).sort((a, b) => a.day - b.day)) {
    if (
      !dated(c.day) ||
      !c.source.trim() ||
      !["competition", "safety"].includes(c.focus) ||
      !Number.isFinite(c.intensity) ||
      c.intensity < 0 ||
      c.intensity > 100 ||
      latest.get(c.source)?.day === c.day
    )
      throw Error("Invalid concern history");
    latest.set(c.source, c);
  }
  const top = (focus: Focus) =>
    Math.max(
      0,
      ...Array.from(latest.values())
        .filter((c) => c.focus === focus)
        .map((c) => c.intensity),
    );
  const safety = top("safety"),
    competition = top("competition");
  const focus =
    safety === competition
      ? ("neutral" as const)
      : safety > competition
        ? ("safety" as const)
        : ("competition" as const);
  const seen = new Set<string>(),
    daily = new Map<number, number>();
  const memory = [];
  for (const l of (book.memory ?? [])
    .filter((l) => own(l) && l.received < gate.day && l.file !== gate.file)
    .sort((a, b) => a.received - b.received || a.file.localeCompare(b.file))) {
    if (
      !dated(l.received) ||
      !l.file.trim() ||
      !bounded(l.before) ||
      !bounded(l.after) ||
      !Number.isFinite(l.delta) ||
      l.delta >= 0 ||
      l.delta < -0.05 ||
      round(l.after - l.before) !== l.delta
    )
      throw Error("Invalid calibration");
    if (seen.has(l.file)) throw Error("Repeated outcome");
    seen.add(l.file);
    const used = daily.get(l.received) ?? 0;
    const applied = round(Math.min(-l.delta, 0.05 - used));
    daily.set(l.received, round(used + applied));
    memory.push({
      file: l.file,
      received: l.received,
      correction: round(applied * 2 ** (-(gate.day - l.received) / 14)),
    });
  }
  const correction = round(memory.reduce((v, l) => v + l.correction, 0));
  const strain = alertness(person, person.stress, person.happiness);
  const coefficient = focus === "competition" ? Math.max(0, strength - correction) : strength;
  const shift = options.bias === false ? 0 : strain * coefficient;
  const start = evidence.risk;
  const perceived = round(
    focus === "competition"
      ? start * Math.max(floor, 1 - shift)
      : focus === "safety"
        ? start + (1 - start) * shift
        : start,
  );
  return {
    film,
    company: gate.company,
    actor,
    day: gate.day,
    focus,
    competition,
    safety,
    evidence,
    strain,
    strength,
    floor,
    coefficient: round(coefficient),
    memory,
    correction,
    perceived,
  };
}

export function evidenceDecision(
  open: ReleaseOpening,
  reader: Executive,
  world: PressureInput,
  seed: string,
  book: RecordBook,
  options: ReadingOptions = {},
) {
  const reading = readThreat(open, reader, book, options);
  // The frozen engine is called with its old discount disabled. This keeps
  // the original action mapping, charter and policy draws without using
  // urgency a second time. No world outcome can enter the risk assessment.
  const order = pressureDecision(open, reader, world, seed, {
    ...options,
    risk: reading.perceived,
    motivated: false,
    competitionPressure: options.pressure,
    serviceCost: options.service,
  });
  if (!order) return;
  return { ...order, perspective: { ...order.perspective, risk: reading.evidence.risk }, reading };
}
type Order = NonNullable<ReturnType<typeof evidenceDecision>>;
type Outcome = NonNullable<ReturnType<typeof settlePressure>["receipt"]> & { film: string; company: string };

// Distinct targets. One changes an action prior. The other reduces the
// amount of future discounting after a personally observed underestimate.
// Replay each independently, never feed a hidden loss into either target.
export function experience(open: ReleaseOpening, order: Order, notice: Outcome | undefined, day: number) {
  if (
    !notice ||
    !dated(day) ||
    notice.film !== order.reading.film ||
    notice.company !== order.reading.company ||
    open.gate.company !== notice.company ||
    open.gate.file !== order.file ||
    open.gate.day !== order.day ||
    open.charter.executive !== order.actor
  )
    return;
  const action = learnRelease(open.aims, order, notice, day);
  if (!action) return;
  const r = order.reading;
  if (notice.condition !== "severe" || r.focus !== "competition" || r.perceived >= r.evidence.risk)
    return { action };
  const before = r.coefficient;
  const delta = -round(Math.min(0.05, before, 0.1 * 0.8 * (1 - r.perceived)));
  if (!delta) return { action };
  const calibration: Calibration = {
    film: r.film,
    company: r.company,
    actor: order.actor,
    file: order.file,
    received: notice.day,
    before,
    after: round(before + delta),
    delta,
  };
  return { action, calibration };
}
