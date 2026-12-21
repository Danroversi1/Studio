// Offline adjudication only. The learning rule and original histories stay fixed.
import { practice, type Act, type Path, type Practice, type Regime } from "./report-practice";
import { comparePractice } from "./trial-ten";

type Run = ReturnType<typeof comparePractice>;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function request(path: Path, act: Act) {
  if (act.role === "requester") return;
  const parent = path.acts.find((x) => x.role === "requester" && x.file === act.file);
  if (!parent || parent.day >= act.day || parent.action === "wait") throw Error("Unlinked reply");
  return parent.action;
}
function strict(a: Act) {
  return !a.explore && a.strict && !a.below && a.values[a.action] === Math.max(...Object.values(a.values));
}

// Compare choices through the target. Internal scores can differ. Actors
// cannot see the other arm, unreceived packets or today's later deliveries.
function matched(observed: Path, control: Path, target: Act, lost?: string) {
  const n = observed.acts.indexOf(target);
  if (n < 0) throw Error("Missing opportunity");
  for (let i = 0; i <= n; i++) {
    const a = observed.acts[i],
      b = control.acts[i];
    if (
      !b ||
      a.id !== b.id ||
      a.file !== b.file ||
      a.day !== b.day ||
      a.role !== b.role ||
      a.draw !== b.draw ||
      a.explore !== b.explore ||
      !same(Object.keys(a.values), Object.keys(b.values)) ||
      (i < n && a.action !== b.action)
    )
      return;
  }
  const prefix = (p: Path, omit?: string) => p.slips.filter((s) => s.day < target.day && s.id !== omit);
  if (!same(prefix(observed, lost), prefix(control))) return;
  return control.acts[n];
}

export function followSwitch(
  run: Run,
  replay: (intervention: { suppress?: string; undelivered?: string }) => Path,
) {
  const { summary, on } = run;
  const { choice, baseline, proof, index } = summary;
  if (!proof || !choice || !baseline || summary.reason !== "pass") return;
  if (choice.action === baseline.action || !strict(choice) || !strict(baseline))
    throw Error("Ambiguous switch");
  const scores = Object.values(choice.values).sort((a, b) => b - a);
  const margin = Math.round((scores[0] - scores[1]) * 1e9) / 1e9;
  const outcome = on.slips.find((s) => s.id === choice.id);
  const credit = on.credits.find((c) => c.id === choice.id);
  if (
    (outcome &&
      (outcome.day <= choice.day || outcome.role !== choice.role || outcome.file !== choice.file)) ||
    (credit &&
      (!outcome ||
        credit.action !== choice.action ||
        credit.role !== choice.role ||
        credit.file !== choice.file ||
        credit.day !== outcome.day ||
        credit.usable !== outcome.usable))
  )
    throw Error("Mismatched result");
  const later = on.acts.filter(
    (a) => a.role === choice.role && a.day > choice.day && request(on, a) === request(on, choice),
  );
  const first = later[0];
  const next = outcome && later.find((a) => a.day > outcome.day);
  const early = outcome && later.find((a) => a.day <= outcome.day && a.action === baseline.action);
  const setback = !!outcome && !outcome.usable;
  const weakened = setback && !!credit && credit.delta < 0;
  const suppressed = weakened && next ? matched(on, replay({ suppress: choice.id }), next) : undefined;
  const omitted =
    weakened && next ? matched(on, replay({ undelivered: choice.id }), next, choice.id) : undefined;
  const retained = (a?: Act) => a && strict(a) && a.action === choice.action;
  const reason = !outcome
    ? "unreceived"
    : !setback
      ? "usable"
      : !weakened
        ? "no negative credit"
        : !next
          ? "no later opportunity"
          : early
            ? "already returned"
            : !strict(next) || next.action !== baseline.action
              ? "no strict return"
              : !retained(suppressed) || !retained(omitted)
                ? "not isolated"
                : "reversed";
  return {
    index,
    margin,
    choice,
    original: baseline.action,
    outcome,
    credit,
    first,
    repeated: !!retained(first),
    setback,
    weakened,
    early,
    next,
    suppressed,
    omitted,
    reason,
  };
}

export function retentionAt(o: Practice, index: number, regime: Regime) {
  const run = comparePractice(o, index, regime);
  return followSwitch(run, (c) => practice(o, index, regime, c));
}
