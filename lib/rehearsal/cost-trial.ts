import { practice, type Practice, type Control } from "./report-practice";
import { bind, comparable, type ScopedAct, type History } from "./situation-memory";
import {
  complete,
  deliberate,
  issue,
  margin,
  matched,
  same,
  shift,
  type Intervention,
  type Role,
} from "./workload";

function brief(a: ScopedAct) {
  return {
    day: a.day,
    role: a.role,
    action: a.action,
    draw: a.draw,
    values: a.values,
    margin: margin(a),
    explore: a.explore,
    strict: deliberate(a),
  };
}
// This prefix is common to the three cost interventions. There are no
// further initial filings after day 14 or steering decisions between issues.
export function continuation(o: Practice, index: number, h: History, control?: Intervention) {
  const first = issue(o, index, 19, h.lessons);
  const result = complete(o, index, 19, first, control);
  const next = issue(o, index, 24, [...h.lessons, ...result.lessons]);
  const last = complete(o, index, 24, next);
  return { first, result, next, last };
}
type Path = ReturnType<typeof continuation>;
function receiptCheck(path: Path, alternative: Path, control: Intervention) {
  const { role, remove } = control;
  const { result: a } = path,
    { result: b } = alternative;
  const copies = structuredClone(a.copies);
  if (remove === "copy") delete copies[role];
  if (remove === "notice") delete copies[role]!.notice;
  if (
    !same(path.first, alternative.first) ||
    !same(a.job, b.job) ||
    a.completed !== b.completed ||
    !same(copies, b.copies) ||
    !same(
      a.lessons.filter((l) => l.role !== role),
      b.lessons.filter((l) => l.role !== role),
    ) ||
    (remove !== "notice" && b.lessons.some((l) => l.role === role))
  )
    throw Error("Unmatched personal intervention");
}
export function checkCost(path: Path, role: Role, replay: (control: Intervention) => Path) {
  const receipt = path.result.copies[role];
  if (!receipt?.notice) return;
  const i = role === "requester" ? 0 : 1;
  const a = path.first[i],
    b = path.next[i];
  const credit = path.result.lessons.find((l) => l.role === role);
  if (!credit || credit.delta >= 0 || credit.id !== a.id || credit.day !== receipt.day)
    throw Error("Unlinked cost");
  const test = { role, day: receipt.day, delta: credit.delta };
  if (!receipt.usable) return { ...test, reason: "also empty" as const };
  if (!deliberate(a)) return { ...test, reason: "initial choice unavailable" as const };
  if (!b || !comparable(a.context, b.context, true) || b.day <= receipt.day)
    return { ...test, reason: "no comparable decision" as const };
  if (b.explore) return { ...test, reason: "exploration unavailable" as const };
  const alternatives = (["credit", "copy", "notice"] as const).map((remove) => {
    const control = { role, remove };
    const other = replay(control);
    receiptCheck(path, other, control);
    const target = other.next[i];
    if (!matched(b, target) || !same(path.next.slice(0, i).map(brief), other.next.slice(0, i).map(brief)))
      throw Error("Changed decision prefix");
    return target;
  });
  const [suppressed, omitted, noticeOnly] = alternatives;
  if (!same(suppressed, omitted)) throw Error("Unseen credit");
  const isolated =
    deliberate(b) &&
    alternatives.every((c) => deliberate(c) && c.action === a.action) &&
    b.action !== a.action;
  return {
    ...test,
    reason: isolated
      ? ("isolated" as const)
      : !deliberate(b)
        ? ("tie" as const)
        : b.action === a.action
          ? ("repeated" as const)
          : ("not isolated" as const),
    suppressed: brief(suppressed),
    omitted: brief(omitted),
    noticeRemoved: brief(noticeOnly),
    margin: Math.min(...[a, b, ...alternatives].map(margin)),
    laterCost: {
      actual: !!path.last.copies[role]?.notice,
      suppressed: !!replay({ role, remove: "credit" }).last.copies[role]?.notice,
    },
  };
}

// A stricter nested endpoint. The first deliberate change must itself
// require a specific earlier non-top experience with the original controls.
function initialProof(o: Practice, index: number, h: History, a: ScopedAct, original: ScopedAct) {
  const prefix = (control: Control) => {
    const history = bind(o, practice(o, index, "neutral", control), control);
    const originalActs = h.acts;
    if (
      history.acts.length !== originalActs.length ||
      history.acts.some((v, i) => !matched(v, originalActs[i]) || v.action !== originalActs[i].action) ||
      !same(
        history.slips,
        h.slips.filter((s) => s.id !== control.undelivered),
      )
    )
      return false;
    const b = issue(o, index, 19, history.lessons)[a.role === "partner" ? 1 : 0];
    return matched(a, b) && deliberate(b) && b.action === original.action;
  };
  if (!prefix({ off: true })) return;
  for (const lesson of h.lessons) {
    const act = h.acts.find((x) => x.id === lesson.id);
    if (
      !act?.below ||
      act.action !== a.action ||
      !comparable(act.context, a.context, true) ||
      lesson.day >= a.day ||
      !lesson.delta
    )
      continue;
    if (prefix({ suppress: act.id }) && prefix({ undelivered: act.id }))
      return { tried: brief(act), received: lesson.day, delta: lesson.delta };
  }
}

export function costAt(o: Practice, index: number) {
  const historyOpening = { ...o, end: 18 };
  const h = bind(historyOpening, practice(historyOpening, index, "neutral"));
  const path = continuation(o, index, h);
  const reset = issue(o, index, 19, []);
  const change = shift(index, path.first, reset);
  const checks = path.first.flatMap((a) => {
    const result = checkCost(path, a.role, (c) => continuation(o, index, h, c));
    return result ? [result] : [];
  });
  const answer = checks.find((c) => typeof change === "object" && change.role === c.role);
  const returned =
    typeof change === "object" &&
    answer?.reason === "isolated" &&
    path.next.find((a) => a.role === change.role)?.action === change.from;
  const i = typeof change === "object" && change.role === "partner" ? 1 : 0;
  const proof = returned ? initialProof(historyOpening, index, h, path.first[i], reset[i]) : undefined;
  const first = path.first.map(brief);
  return {
    index,
    change,
    returned,
    proof,
    checks,
    first,
    reset: reset.map(brief),
    next: path.next.map(brief),
    record: { booking: path.result.job, completed: path.result.completed, copies: path.result.copies },
    later: { booking: path.last.job, completed: path.last.completed, copies: path.last.copies },
  };
}
