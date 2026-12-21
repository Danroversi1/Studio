// Offline matched pairs. Score the first conflicting act, never a change
// to a probability, a delivery, or an unrelated decision after paths diverge.
import { createHash } from "node:crypto";
import {
  practice,
  sampleSize,
  type Act,
  type Credit,
  type Path,
  type Practice,
  type Regime,
} from "./report-practice";

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const before = (path: Path, day: number, omit?: string) =>
  path.slips.filter((s) => s.day < day && s.id !== omit);

function firstDifference(on: Path, off: Path) {
  for (let n = 0; n < on.acts.length; n++) {
    const a = on.acts[n],
      b = off.acts[n];
    if (
      !b ||
      a.id !== b.id ||
      a.day !== b.day ||
      a.role !== b.role ||
      a.file !== b.file ||
      a.draw !== b.draw ||
      a.explore !== b.explore ||
      !same(Object.keys(a.values), Object.keys(b.values))
    )
      throw Error("Mismatched opportunities");
    if (a.action === b.action) continue;
    if (!same(before(on, a.day), before(off, b.day))) throw Error("Unmatched information");
    return n;
  }
  if (off.acts.length !== on.acts.length || !same(on.slips, off.slips)) throw Error("Unmatched outcomes");
  return -1;
}

function restores(on: Path, off: Path, control: Path, n: number, omitted?: string) {
  const target = on.acts[n];
  if (!same(before(on, target.day, omitted), before(control, target.day))) return false;
  for (let k = 0; k <= n; k++) {
    const a = off.acts[k],
      b = control.acts[k];
    if (
      !b ||
      a.day !== b.day ||
      a.id !== b.id ||
      a.action !== b.action ||
      a.draw !== b.draw ||
      !same(Object.keys(a.values), Object.keys(b.values))
    )
      return false;
  }
  return control.acts[n].strict && !control.acts[n].explore;
}

function incoming(path: Path, act: Act) {
  return act.role === "partner"
    ? path.acts.find((a) => a.role === "requester" && a.file === act.file)?.action
    : undefined;
}

export function candidates(on: Path, next: Act) {
  return on.credits.flatMap((credit) => {
    if (credit.role !== next.role || credit.action !== next.action || credit.day >= next.day || !credit.delta)
      return [];
    const tried = on.acts.find((a) => a.id === credit.id);
    if (
      !tried ||
      !tried.below ||
      tried.role !== next.role ||
      tried.action !== next.action ||
      tried.day >= credit.day ||
      incoming(on, tried) !== incoming(on, next)
    )
      return [];
    return [{ tried, credit }];
  });
}

type Proof = { tried: Act; credit: Credit; day: number; restored: string };
export function comparePractice(o: Practice, index: number, regime: Regime) {
  const run = (control = {}) => practice(o, index, regime, control);
  const on = run(),
    off = run({ off: true });
  const n = firstDifference(on, off);
  let proof: Proof | undefined;
  let reason = "same";
  if (n !== -1) {
    const a = on.acts[n],
      b = off.acts[n];
    if (a.explore || b.explore) throw Error("Exploration changed");
    reason = "tie";
    if (a.strict && b.strict) {
      reason = "no qualifying earlier action";
      for (const { tried, credit } of candidates(on, a)) {
        const suppressed = run({ suppress: credit.id });
        reason = "lesson not necessary";
        if (!restores(on, off, suppressed, n)) continue;
        const lost = run({ undelivered: credit.id });
        reason = "delivery not necessary";
        if (!restores(on, off, lost, n, credit.id)) continue;
        if (!same(on, run()) || !same(off, run({ off: true }))) throw Error("Unstable replay");
        proof = { tried, credit, day: a.day, restored: b.action };
        reason = "pass";
        break;
      }
    }
  }
  const summary = {
    index,
    reason,
    exchange: on.acts.some((a) => a.role === "partner"),
    tried: on.acts.some((a) => a.below),
    credited: on.credits.some((c) => on.acts.some((a) => a.id === c.id && a.below)),
    ...(n !== -1 && { choice: on.acts[n], baseline: off.acts[n] }),
    ...(proof && { proof }),
  };
  return { summary, on, off };
}

export function sweep(o: Practice, regime: Regime) {
  const digest = createHash("sha256");
  const passed: number[] = [],
    policies = new Set<number>(),
    calendars = new Set<number>();
  const reasons: Record<string, number> = {};
  const byRole = { requester: 0, partner: 0 };
  let exchanges = 0,
    tried = 0,
    credited = 0,
    firstSwitch: number | undefined;
  let primary: ReturnType<typeof comparePractice> | undefined;
  let example: typeof primary;
  for (let index = 0; index < sampleSize; index++) {
    const result = comparePractice(o, index, regime);
    const row = result.summary;
    if (index === 0) primary = result;
    if (row.choice && firstSwitch === undefined) firstSwitch = index;
    if (row.proof) {
      if (!example) example = result;
      passed.push(index);
      byRole[row.proof.tried.role]++;
      calendars.add(Math.floor(index / 64));
      policies.add(index % 64);
    }
    reasons[row.reason] = (reasons[row.reason] ?? 0) + 1;
    exchanges += Number(row.exchange);
    tried += Number(row.tried);
    credited += Number(row.credited);
    digest.update(JSON.stringify(row) + "\n");
  }
  if (!example && firstSwitch !== undefined) example = comparePractice(o, firstSwitch, regime);
  return {
    regime,
    total: sampleSize,
    exchanges,
    tried,
    credited,
    changes: sampleSize - (reasons.same ?? 0),
    reasons,
    qualifying: passed.length,
    byRole,
    calendars: calendars.size,
    policies: policies.size,
    passed,
    primary: primary!.summary,
    example: example?.summary,
    ledger: digest.digest("hex"),
  };
}
