// Rehearsal assumptions, not incident probabilities. The gate is the signed
// status visible at decision time. Other evidence must already be in this
// reader's inbox at the end of the preceding story day.
import type { Gate } from "./release-charter";

export type RiskScope = {
  film: string;
  actor: string;
  gate: Pick<Gate, "company" | "day" | "file" | "safety">;
  safetyOfficer: string;
};

export type RiskReceipt = {
  film: string;
  company: string;
  actor: string; // Recipient
  file: string; // Release this record concerns, including an explicitly linked prior incident
  source: string; // Stable underlying evidence, shared by copies and corrections
  by: string;
  version: number;
  issued: number;
  received: number;
  kind: "report" | "finding" | "incident";
  signal: "warning" | "reassurance" | "withdrawn";
};

export type RiskTrace = Pick<
  RiskReceipt,
  "source" | "by" | "version" | "issued" | "received" | "kind" | "signal"
> & {
  contribution: number;
};

const anchors = { pending: 0.5, stop: 0.9, clear: 0.1 } as const;
const limits = { report: 0.15, finding: 0.2, incident: 0.1 } as const;
const valid = (n: number) => Number.isSafeInteger(n) && n > 0;
const id = (s: string) => typeof s === "string" && !!s && s.trim() === s;
const round = (n: number) => Math.round(n * 1e9) / 1e9;

export function knownRisk(scope: RiskScope, receipts: readonly RiskReceipt[]) {
  const { film, actor, safetyOfficer, gate: g } = scope;
  if (![film, actor, safetyOfficer, g.company, g.file].every(id) || !valid(g.day))
    throw Error("Invalid risk scope");
  const mark = g.safety;
  if (
    mark !== undefined &&
    (!mark ||
      mark.by !== safetyOfficer ||
      mark.file !== g.file ||
      !valid(mark.day) ||
      mark.day > g.day ||
      !["stop", "clear"].includes(mark.verdict))
  )
    throw Error("Invalid safety signature");
  const gate = mark?.verdict ?? "pending";
  const base = anchors[gate];

  const visible = receipts.filter(
    (r) =>
      r.film === film &&
      r.company === g.company &&
      r.file === g.file &&
      r.actor === actor &&
      r.received < g.day,
  );
  // Sort by revision, not arrival. A late duplicate cannot resurrect a
  // retired record. Only the explicitly listed fields may reach the trace.
  visible.sort((a, b) => a.version - b.version || a.received - b.received);
  const latest = new Map<string, RiskReceipt>();
  for (const r of visible) {
    if (
      !id(r.source) ||
      !id(r.by) ||
      !valid(r.issued) ||
      !valid(r.received) ||
      r.issued > r.received ||
      !valid(r.version) ||
      !Object.hasOwn(limits, r.kind) ||
      !["warning", "reassurance", "withdrawn"].includes(r.signal) ||
      (r.kind === "report" && r.by !== safetyOfficer) ||
      (r.kind === "finding" && (r.by === safetyOfficer || r.by === actor)) ||
      (r.kind === "incident" && (r.by === actor || r.signal === "reassurance"))
    )
      throw Error("Invalid risk receipt");
    const old = latest.get(r.source);
    if (old) {
      if (
        r.by !== old.by ||
        r.kind !== old.kind ||
        r.issued < old.issued ||
        (r.version === old.version && (r.issued !== old.issued || r.signal !== old.signal))
      )
        throw Error("Conflicting risk evidence");
      if (r.version === old.version) continue;
    }
    latest.set(r.source, r);
  }

  // Each channel contributes at most its own weight. Repetition is not
  // independent corroboration. Withdrawals are visible but have no vote.
  const counts = { report: 0, finding: 0, incident: 0 };
  for (const row of latest.values()) if (row.signal !== "withdrawn") counts[row.kind]++;
  const trace: RiskTrace[] = [];
  let total: number = base;
  for (const source of [...latest.keys()].sort()) {
    const { by, version, issued, received, kind, signal } = latest.get(source)!;
    const delta =
      signal === "withdrawn" ? 0 : ((signal === "warning" ? 1 : -1) * limits[kind]) / counts[kind];
    total += delta;
    trace.push({ source, by, version, issued, received, kind, signal, contribution: round(delta) });
  }
  const risk = round(Math.min(1, Math.max(0, total)));
  return { risk, gate, base, trace, adjustment: round(risk - total) };
}
