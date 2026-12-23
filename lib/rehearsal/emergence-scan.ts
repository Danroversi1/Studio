import { fingerprint, protocol, verifyOpening, type Opening } from "./emergence-opening";
import { scanGoalControl } from "./goal-benchmark";
import pin from "../../benchmarks/learning-emergence-v1.json";

type Gap = { raw: number; effective: number };
const epsilon = 1e-8;

export function coverage(gaps: Gap[]) {
  const leads: number[] = [];
  let ties = 0, conflicts = 0;
  for (const { raw, effective } of gaps) {
    if (![raw, effective].every(Number.isFinite)) throw Error("Invalid lead");
    if (Math.min(raw, effective) < -epsilon) conflicts++;
    else if (Math.min(raw, effective) <= epsilon) ties++;
    else leads.push(Math.max(raw, effective));
  }
  const under = (limit: number) => leads.filter(n => n < limit - epsilon).length;
  return { total: gaps.length, conflicts, ties, under25: under(0.25), under40: under(0.40), under60: under(0.60) };
}

export function scanOpening(opening: Opening) {
  if (pin.protocol !== protocol) throw Error("Wrong sample");
  const worlds = verifyOpening(opening, pin.sha256);
  const runs = worlds.map(scanGoalControl);
  const summarize = (where: "exchange" | "initiative" | "grossExchange" | "grossInitiative") => ({
    ...coverage(runs.flatMap(r => r[where])),
    seeds: coverageBySeed(runs.map(r => coverage(r[where]))),
  });
  const exchange = summarize("exchange"), initiative = summarize("initiative");
  return {
    fixture: protocol, fingerprint: pin.sha256, mode: "control-only", calendars: runs.length,
    paths: new Set(runs.map(r => r.footprint)).size,
    grossExchange: summarize("grossExchange"), grossInitiative: summarize("grossInitiative"),
    exchange, initiative, eligible: !!(exchange.under40 || initiative.under40),
    bySeed: runs.map((r, i) => ({
      index: i + 1, verificationGoals: r.verificationGoals,
      priorityActors: r.priorityActors, askingActors: r.askingActors, respondersWithPriorities: r.respondersWithPriorities,
      meetings: r.meetings, requests: r.witnessedRequests, receipts: r.observedReceipts,
      exchange: coverage(r.exchange), initiative: coverage(r.initiative),
    })),
    // Compare reruns without releasing private choices or actor IDs.
    controls: fingerprint(runs),
  };
}

function coverageBySeed(rows: ReturnType<typeof coverage>[]) {
  return { under25: rows.filter(r => r.under25).length, under40: rows.filter(r => r.under40).length,
    under60: rows.filter(r => r.under60).length };
}
