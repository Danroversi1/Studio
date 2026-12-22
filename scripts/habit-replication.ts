// Read-only. Reproduce both Trial 13 ledgers before using fresh calendar blocks.
// No identifiers, story wording or hidden circumstances in the score explanations.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { costAt, continuation } from "../lib/rehearsal/cost-trial";
import { sampleSize, practice, type Practice } from "../lib/rehearsal/report-practice";
import { bind, recall, type Lesson, type ScopedAct } from "../lib/rehearsal/situation-memory";
import { explainRecall } from "../lib/rehearsal/receipt-trace";
import { same, type Role } from "../lib/rehearsal/workload";
import type { Action } from "../lib/rehearsal/learning";

type Row = ReturnType<typeof costAt>;
type Original = {
  freeze: { parent: string; sources: Record<string, string> };
  fingerprint: string;
  cases: { copy: boolean; ledgers: string[]; primary: Row }[];
};
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const source = (f: string) => hash(readFileSync(f, "utf8"));
const files = ["docs/trial-fourteen.md", "scripts/habit-replication.ts", "lib/rehearsal/receipt-trace.ts"];
const frozen = ["cost-trial", "workload", "situation-memory", "report-practice", "learning"].map(
  (s) => "lib/rehearsal/" + s + ".ts",
);
const roles = ["requester", "partner"] as const;

function coverage(indices: number[]) {
  return {
    paths: indices.length,
    calendars: new Set(indices.map((i) => Math.floor(i / 64))).size,
    streams: new Set(indices.map((i) => i % 64)).size,
  };
}
function explain(o: Practice, index: number, r: Row) {
  const opening = { ...o, end: 18 },
    h = bind(opening, practice(opening, index, "neutral"));
  const p = continuation(o, index, h);
  function trace(a: ScopedAct, other: Action, lessons: Lesson[]) {
    const t = explainRecall(o[a.role].prior, lessons, a.context, a.day, a.action, other);
    if (Math.abs(t.gap - (a.values[a.action]! - a.values[other]!)) > 1e-8)
      throw Error("Explanation mismatch");
    const entries = t.entries.slice(0, 3);
    // Preserve a necessary recent cost even if three other changes are larger.
    const notice = p.result.copies[a.role]?.notice;
    const cost = notice && t.entries.find((e) => e.file === notice.file);
    if (cost && !entries.includes(cost)) entries.push(cost);
    return {
      day: a.day,
      winner: a.action,
      other,
      base: t.base,
      gap: t.gap,
      entries,
      remainder: t.gap - t.base - entries.reduce((s, e) => s + e.effect, 0),
      ...(cost ? { notice } : {}),
    };
  }
  const d = typeof r.change === "object" ? r.change : undefined;
  const check = r.checks.find((c) => c.reason === "isolated");
  const a = p.first.find((a) => a.role === d?.role);
  const acquired = a && d && trace(a, d.from, h.lessons);
  const later = p.next.find((a) => a.role === check?.role);
  const learned = [...h.lessons, ...p.result.lessons];
  const reaction = later && trace(later, p.first.find((b) => b.role === later.role)!.action, learned);
  let close;
  if (r.returned && a) {
    const target = { ...a.context, version: "ranking-only", concern: "ranking-only" };
    const prior = o[a.role].prior;
    const values = recall(prior, [...learned, ...p.last.lessons], target, 30);
    const without = recall(prior, learned, target, 30);
    const final = p.last.copies[a.role]!;
    close = { values, without, usable: final.usable, delayed: !!final.notice };
  }
  return { index: r.index, role: d?.role ?? check?.role, acquired, reaction, close };
}
function study(opening: Practice, start: number, archive?: Original["cases"][number]) {
  const traces: ReturnType<typeof explain>[] = [],
    ledgers: string[] = [],
    rows: Row[] = [];
  let primary: Row | undefined;
  const exposed = { requester: 0, partner: 0 };
  const ambiguous: number[] = [];
  for (let offset = 0; offset < 4; offset++) {
    const world = {
      ...opening,
      report: JSON.stringify(["cost-calendar-v1", start + offset, opening.report]),
    };
    const digest = createHash("sha256");
    for (let i = 0; i < sampleSize; i++) {
      const r = costAt(world, i);
      r.index += sampleSize * offset;
      if (typeof r.change === "object") r.change.index = r.index;
      if (!r.index) primary = r;
      for (const c of r.checks) exposed[c.role]++;
      if (r.change === "ambiguous") ambiguous.push(r.index);
      if (typeof r.change === "object" || r.checks.some((c) => c.reason === "isolated")) {
        traces.push(explain(world, i, r));
        rows.push(r);
      }
      digest.update(JSON.stringify(r) + "\n");
    }
    ledgers.push(digest.digest("hex"));
  }
  if (archive && (!same(ledgers, archive.ledgers) || !same(primary, archive.primary)))
    throw Error("Changed history");
  function results(role: Role) {
    const changed = rows.filter((r) => typeof r.change === "object" && r.change.role === role);
    const eligible = changed.filter((r) =>
      r.checks.some((c) => c.role === role && "suppressed" in c && c.reason !== "tie"),
    );
    const returned = eligible.filter((r) => r.returned);
    const strong = returned.filter(
      (r) =>
        typeof r.change === "object" &&
        r.change.margin >= 0.01 &&
        r.checks.some((c) => c.role === role && c.reason === "isolated" && c.margin >= 0.01),
    );
    const concentrated = new Map<number, number>();
    for (const r of returned) {
      const key = Math.floor(r.index / 64);
      concentrated.set(key, (concentrated.get(key) ?? 0) + 1);
    }
    const count = (rs: Row[]) => coverage(rs.map((r) => r.index));
    const e = count(eligible),
      s = count(strong);
    return {
      role,
      changes: count(changed),
      exposed: exposed[role],
      eligible: e,
      returns: count(returned),
      strong: s,
      topThree: [...concentrated.values()].sort((a, b) => b - a).slice(0, 3),
      affected: count(rows.filter((r) => r.checks.some((c) => c.role === role && c.reason === "isolated"))),
      strictChain: count(returned.filter((r) => r.proof)),
      verdict:
        e.calendars < 10 || e.streams < 2
          ? "unavailable"
          : s.calendars >= 10 && s.streams >= 2
            ? "replicated"
            : "below coverage",
    };
  }
  return {
    start,
    total: 4 * sampleSize,
    primary,
    ledgers,
    ambiguous: ambiguous.length,
    roles: roles.map(results),
    traces,
    returns: rows.filter((r) => r.returned),
  };
}
try {
  const [mode, path, pin] = process.argv.slice(2);
  const raw = readFileSync(0, "utf8"),
    parent = readFileSync(path, "utf8");
  const previous: Original = JSON.parse(parent);
  const inputs: { opening: Practice; copy: boolean }[] = JSON.parse(raw).frozen.manifest.cases;
  if (
    previous.freeze.parent !== hash(raw) ||
    hash(JSON.stringify(previous.freeze)) !== previous.fingerprint ||
    inputs.length !== 2 ||
    previous.cases.length !== 2 ||
    inputs.some((s, i) => s.copy !== (i === 1) || s.copy !== previous.cases[i].copy) ||
    frozen.some((f) => source(f) !== previous.freeze.sources[f])
  )
    throw Error("Changed inputs");
  const freeze = {
    raw: hash(raw),
    parent: hash(parent),
    sources: Object.fromEntries([...files, ...frozen].map((f) => [f, source(f)])),
  };
  const fingerprint = hash(JSON.stringify(freeze));
  if (mode === "freeze") console.log(JSON.stringify({ freeze, fingerprint }, null, 2));
  else if (mode === "run" && fingerprint === pin) {
    const original = inputs.map((s, i) => study(s.opening, 1, previous.cases[i]));
    const fresh = inputs.map((s) => study(s.opening, 5));
    console.log(JSON.stringify({ freeze, fingerprint, original, fresh }));
  } else throw Error("Missing pin");
} catch {
  console.error("Stopped. Check the freeze, private inputs, source and original ledgers.");
  process.exitCode = 1;
}
