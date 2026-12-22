// Offline, private, deterministic. Keep every index including no-contact days.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { sampleSize, type Practice } from "../lib/rehearsal/report-practice";
import { costAt } from "../lib/rehearsal/cost-trial";
import type { Role } from "../lib/rehearsal/workload";

const files = [
  "docs/trial-thirteen.md",
  "scripts/cost-trial.ts",
  ...["cost-trial", "workload", "situation-memory", "report-practice", "learning"].map(
    (x) => "lib/rehearsal/" + x + ".ts",
  ),
];
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const source = (f: string) => hash(readFileSync(f, "utf8"));
type Parent = {
  frozen: {
    manifest: { sources: Record<string, string>; cases: { opening: Practice; copy: boolean }[] };
    fingerprint: string;
  };
};
type Row = ReturnType<typeof costAt>;
function openings(raw: string) {
  const { manifest, fingerprint } = (JSON.parse(raw) as Parent).frozen;
  if (
    hash(JSON.stringify(manifest)) !== fingerprint ||
    manifest.cases.length !== 2 ||
    files.slice(-2).some((f) => manifest.sources[f] !== source(f))
  )
    throw Error("Changed parent");
  for (const [i, { copy, opening: o }] of manifest.cases.entries()) {
    if (
      copy !== (i === 1) ||
      o.end !== 30 ||
      !o.report ||
      o.start < 1 ||
      o.start > 14 ||
      o.requester.actor === o.partner.actor ||
      [o.requester, o.partner].some(
        (p) => !p.actor || !p.concern || p.through < 18 || Object.keys(p.prior).length < 2,
      )
    )
      throw Error("Invalid opening");
  }
  return manifest.cases;
}
// Optimistic upper bound. A filing can change the gap by at most .05
// even if it lands on the best possible day and always helps the challenger.
function capacity(o: Practice, role: Role) {
  const scores = Object.values(o[role].prior).sort((a, b) => b - a);
  const gap = scores[0] - scores[1],
    response = Number(role === "partner");
  let bound = 0;
  for (let file = o.start; file <= 14; file++)
    bound += 0.05 * 2 ** (-(19 + response - (file + 4 - response)) / 14);
  return { gap, bound, reachableByBound: bound > gap };
}
class Coverage {
  paths = 0;
  calendars = new Set<number>();
  streams = new Set<number>();
  add(index: number) {
    this.paths++;
    this.calendars.add(Math.floor(index / 64));
    this.streams.add(index % 64);
  }
  counts() {
    return { paths: this.paths, calendars: this.calendars.size, streams: this.streams.size };
  }
}
function counter(role: Role) {
  const exposed = new Coverage(),
    eligible = new Coverage(),
    affected = new Coverage(),
    changes = new Coverage(),
    learnedEligible = new Coverage(),
    returns = new Coverage(),
    strictChain = new Coverage();
  const reasons: Record<string, number> = {};
  let fragile = 0,
    narrowChanges = 0,
    avoided = 0,
    incurred = 0;
  function record(r: Row) {
    const changed = typeof r.change === "object" && r.change.role === role;
    if (changed) {
      changes.add(r.index);
      if (typeof r.change === "object" && r.change.margin < 0.01) narrowChanges++;
    }
    const result = r.checks.find((c) => c.role === role);
    if (!result) return;
    exposed.add(r.index);
    reasons[result.reason] = (reasons[result.reason] ?? 0) + 1;
    if (result.reason === "tie" || !("suppressed" in result)) return;
    eligible.add(r.index);
    if (changed) learnedEligible.add(r.index);
    if (result.reason !== "isolated") return;
    affected.add(r.index);
    if (result.laterCost.suppressed && !result.laterCost.actual) avoided++;
    if (result.laterCost.actual && !result.laterCost.suppressed) incurred++;
    if (!r.returned || !changed) return;
    returns.add(r.index);
    if (r.proof) strictChain.add(r.index);
    if (result.margin < 0.01 || (typeof r.change === "object" && r.change.margin < 0.01)) fragile++;
  }
  function summary() {
    const adequate = learnedEligible.calendars.size >= 10 && learnedEligible.streams.size >= 2;
    return {
      role,
      changes: changes.counts(),
      narrowChanges,
      exposed: exposed.counts(),
      reasons,
      eligible: eligible.counts(),
      affected: affected.counts(),
      avoided,
      incurred,
      learnedEligible: learnedEligible.counts(),
      returns: returns.counts(),
      fragile,
      strictChain: strictChain.counts(),
      verdict: !adequate ? "unavailable" : returns.paths ? "observed" : "none observed",
    };
  }
  return { record, summary };
}
function study(o: Practice) {
  const requester = counter("requester"),
    partner = counter("partner"),
    ledgers: string[] = [];
  const rows: Row[] = [];
  let primary: Row | undefined,
    ambiguous = 0,
    noContact = 0,
    delayed = 0;
  for (let block = 1; block <= 4; block++) {
    const world = { ...o, report: JSON.stringify(["cost-calendar-v1", block, o.report]) };
    const digest = createHash("sha256");
    for (let i = 0; i < sampleSize; i++) {
      const r = costAt(world, i);
      r.index += (block - 1) * sampleSize;
      if (typeof r.change === "object") r.change.index = r.index;
      if (!r.index) primary = r;
      if (r.change === "ambiguous") ambiguous++;
      if (r.first.length === 1) noContact++;
      if (r.record.completed > r.record.booking.due) delayed++;
      requester.record(r);
      partner.record(r);
      if (
        r.returned ||
        r.checks.some((c) => c.reason === "isolated") ||
        (typeof r.change === "object" && r.checks.length)
      )
        rows.push(r);
      digest.update(JSON.stringify(r) + "\n");
    }
    ledgers.push(digest.digest("hex"));
  }
  return {
    total: 4 * sampleSize,
    primary,
    ambiguous,
    noContact,
    delayed,
    requester: requester.summary(),
    partner: partner.summary(),
    ledgers,
    rows,
  };
}
try {
  const raw = readFileSync(0, "utf8"),
    data = openings(raw);
  const freeze = {
    parent: hash(raw),
    sources: Object.fromEntries(files.map((f) => [f, source(f)])),
    capacity: data.map(({ copy, opening: o }) => ({
      copy,
      requester: capacity(o, "requester"),
      partner: capacity(o, "partner"),
    })),
  };
  const fingerprint = hash(JSON.stringify(freeze));
  const [mode, pin] = process.argv.slice(2);
  if (mode === "freeze") console.log(JSON.stringify({ freeze, fingerprint }, null, 2));
  else if (mode === "run" && pin === fingerprint)
    console.log(
      JSON.stringify(
        { freeze, fingerprint, cases: data.map(({ opening, copy }) => ({ copy, ...study(opening) })) },
        null,
        2,
      ),
    );
  else throw Error("Check freeze");
} catch {
  console.error("Stopped. Check the parent, fingerprint and matched replays.");
  process.exitCode = 1;
}
