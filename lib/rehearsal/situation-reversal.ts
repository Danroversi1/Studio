import { practice, type Act, type Control, type Practice } from "./report-practice";
import { bind, comparable, intake, type History, type ScopedAct } from "./situation-memory";
import { comparePractice } from "./trial-ten";

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const strict = (a?: Act) =>
  !!a && !a.explore && a.strict && !a.below && a.values[a.action] === Math.max(...Object.values(a.values));
function margin(a: Act) {
  const [first, second] = Object.values(a.values).sort((a, b) => b - a);
  return Math.round((first - second) * 1e9) / 1e9;
}
function opportunity(a: ScopedAct, b?: ScopedAct) {
  return (
    !!b &&
    comparable(a.context, b.context) &&
    a.id === b.id &&
    a.day === b.day &&
    a.file === b.file &&
    a.role === b.role &&
    a.draw === b.draw &&
    a.explore === b.explore &&
    same(Object.keys(a.values), Object.keys(b.values))
  );
}

// Return only what the two matched decisions establish. Omit private keys.
function decision(a?: Act) {
  return (
    a && {
      day: a.day,
      role: a.role,
      action: a.action,
      values: a.values,
      draw: a.draw,
      explore: a.explore,
      strict: strict(a),
      margin: margin(a),
    }
  );
}
function matched(path: History, control: History, next: ScopedAct, missing?: string) {
  const n = path.acts.indexOf(next);
  if (n < 0) throw Error("Unknown comparison");
  for (let i = 0; i <= n; i++) {
    const a = path.acts[i],
      b = control.acts[i];
    if (!opportunity(a, b) || (i < n && a.action !== b.action)) return;
  }
  const receipts = (h: History, omit?: string) => h.slips.filter((s) => s.day < next.day && s.id !== omit);
  if (same(receipts(path, missing), receipts(control))) return control.acts[n];
}

export function reversal(
  path: History,
  choice: ScopedAct,
  original: Act["action"],
  replay: (control: Control) => History,
) {
  if (!strict(choice) || choice.action === original || !path.acts.includes(choice))
    throw Error("Missing deliberate change");
  const slip = path.slips.find((s) => s.id === choice.id);
  const credit = path.lessons.find((l) => l.id === choice.id);
  if (
    credit &&
    (!slip ||
      !comparable(credit.context, choice.context) ||
      credit.action !== choice.action ||
      credit.day !== slip.day ||
      credit.usable !== slip.usable)
  )
    throw Error("Unmatched setback");
  const later = path.acts.filter(
    (a) =>
      a.day > choice.day &&
      (comparable(choice.context, a.context) || comparable(choice.context, a.context, true)),
  );
  const early = slip && later.find((a) => a.day <= slip.day && a.action === original);
  const next = slip && later.find((a) => a.day > slip.day);
  const scope = next && (comparable(choice.context, next.context) ? "same" : "new");
  const weakened = !!(slip && !slip.usable && credit && credit.delta < 0);
  const test = weakened && next && !early && !next.explore;
  const suppressed = test ? matched(path, replay({ suppress: choice.id }), next!) : undefined;
  const omitted = test ? matched(path, replay({ undelivered: choice.id }), next!, choice.id) : undefined;
  const keeps = (a?: Act) => strict(a) && a!.action === choice.action;
  const reason = !slip
    ? "unreceived"
    : slip.usable
      ? "usable"
      : !weakened
        ? "no negative credit"
        : !next
          ? "no later opportunity"
          : early
            ? "already returned"
            : next.explore
              ? "exploration unavailable"
              : !strict(next) || next.action !== original
                ? "no strict return"
                : !keeps(suppressed) || !keeps(omitted)
                  ? "not isolated"
                  : "reversed";
  return {
    choice: decision(choice)!,
    original,
    slip,
    delta: credit?.delta,
    late: credit?.late,
    weakened,
    early: early?.day,
    scope,
    next: decision(next),
    suppressed: decision(suppressed),
    omitted: decision(omitted),
    reason,
    fragile: reason === "reversed" && [choice, next!, suppressed!, omitted!].some((a) => margin(a) < 0.01),
  };
}

type Mode = "carry" | "reset" | "timely" | "absent";
function extend(o: Practice, index: number, h: History, mode: Mode): History {
  if (mode === "absent") return h;
  const lessons = mode === "reset" ? [] : mode === "timely" ? h.lessons.filter((l) => !l.late) : h.lessons;
  // Reset is an intervention on recall only. The original receipts and
  // originating losses remain visible to the auditor in all four arms.
  return { ...h, acts: [...h.acts, ...intake(o, index, lessons)] };
}

// A difference from resetting memory is descriptive. It may be caused by
// dozens of receipts, unlike the single-loss endpoint above.
function difference(actual: ScopedAct[], control: ScopedAct[]) {
  for (let i = 0; i < actual.length; i++) {
    const a = actual[i],
      b = control[i];
    if (!opportunity(a, b)) throw Error("Unmatched intake");
    if (a.action !== b.action) return strict(a) && strict(b) ? a.role : "ambiguous";
  }
  if (actual.length !== control.length) throw Error("Unexplained extra request");
  return "same";
}
export function situationAt(o: Practice, index: number) {
  const { summary, on, off } = comparePractice(o, index, "neutral");
  const first = bind(o, on);
  const newActs = intake(o, index, first.lessons);
  const reset = intake(o, index, []);
  const timely = intake(
    o,
    index,
    first.lessons.filter((l) => !l.late),
  );
  const { choice, baseline, proof } = summary;
  function score() {
    if (!proof || !choice || !baseline) return;
    const find = (h: History, id: string) => h.acts.find((a) => a.id === id)!;
    const a = find(first, choice.id);
    const tried = find(first, proof.tried.id);
    const b = find(bind(o, off, { off: true }), baseline.id);
    if (
      !opportunity(a, b) ||
      !strict(b) ||
      !comparable(tried.context, a.context) ||
      proof.credit.id !== tried.id ||
      !first.lessons.some((l) => l.id === tried.id && l.day < a.day)
    )
      throw Error("Unmatched original switch");
    const run = (mode: Mode) =>
      reversal(extend(o, index, first, mode), a, b.action, (control) =>
        extend(o, index, bind(o, practice(o, index, "neutral", control), control), mode),
      );
    const carry = run("carry"),
      absent = run("absent"),
      cleared = run("reset"),
      onTime = run("timely");
    const transfer =
      carry.scope === "new" &&
      carry.reason === "reversed" &&
      absent.reason === "no later opportunity" &&
      cleared.reason !== "reversed";
    return { tried: decision(tried), firstCredit: proof.credit, carry, absent, cleared, onTime, transfer };
  }
  return {
    index,
    initial: summary.reason,
    changed: !!choice,
    receiptAfterClose: first.lessons.some((l) => l.late),
    intake: newActs.map(decision),
    reset: reset.map(decision),
    memoryChange: difference(newActs, reset),
    lateChange: difference(newActs, timely),
    score: score(),
  };
}
