// Offline only. A Practice contains exactly one version, concern per role and pair.
// Bind those identities at the boundary, before joining any episodes.
import { movement, probe, type Action, type Values } from "./learning";
import type { Act, Control, Credit, Path, Practice } from "./report-practice";

type Role = Act["role"];
export type Situation = {
  actor: string;
  partner: string;
  concern: string;
  version: string;
  kind: string;
  role: Role;
  request: Action | null;
};
export type ScopedAct = Act & { context: Situation };
export type Lesson = Credit & { context: Situation; late: boolean };
export type History = { acts: ScopedAct[]; slips: Path["slips"]; lessons: Lesson[] };
const round = (n: number) => Math.round(n * 1e9) / 1e9;
const kind = "documentary-check";
const context = (o: Practice, role: Role, request: Action | null): Situation => ({
  actor: o[role].actor,
  partner: o[role === "partner" ? "requester" : "partner"].actor,
  role,
  concern: o[role].concern,
  version: o.report,
  kind,
  request,
});

// No wildcard for unknown identities. Only the distinct, new concern
// endpoint can deliberately cross both version and concern boundaries.
export function comparable(a: Situation, b: Situation, across = false) {
  return !!(
    a.actor &&
    a.partner &&
    a.actor !== a.partner &&
    a.kind &&
    a.concern &&
    b.concern &&
    a.version &&
    b.version &&
    (a.role === "requester" ? a.request === null : a.request === "verify" || a.request === "confront") &&
    a.actor === b.actor &&
    a.partner === b.partner &&
    a.kind === b.kind &&
    a.role === b.role &&
    a.request === b.request &&
    (a.concern !== b.concern) === across &&
    (a.version !== b.version) === across
  );
}

export function bind(o: Practice, path: Path, control: Control = {}): History {
  const byId = new Map<string, ScopedAct>();
  const acts = path.acts.map((a) => {
    const parent = a.role === "partner" ? byId.get("requester/" + a.file) : undefined;
    const who = context(o, a.role, parent?.action ?? null);
    if (
      byId.has(a.id) ||
      a.id !== a.role + "/" + a.file ||
      !comparable(who, who) ||
      a.day !== a.file + Number(a.role === "partner") ||
      a.day > o[a.role].through ||
      a.day < o.start ||
      a.day > o.end ||
      a.values[a.action] === undefined
    )
      throw Error("Invalid decision context");
    const act = { ...a, context: who };
    byId.set(a.id, act);
    return act;
  });

  // Preserve the original on-time ledger. Independently settle late copies
  // to private memory only, after this person's last possible original act.
  const lessons: Lesson[] = [];
  const values = { requester: { ...o.requester.prior }, partner: { ...o.partner.prior } };
  const seen = new Set<string>(),
    spent = new Map<string, number>();
  let lastDay = 0,
    lastFile = 0,
    cursor = 0;
  for (const slip of path.slips) {
    const a = byId.get(slip.id);
    if (
      !a ||
      a.role !== slip.role ||
      a.file !== slip.file ||
      slip.day <= a.day ||
      slip.day > o.end ||
      slip.day < lastDay ||
      (slip.day === lastDay && slip.file < lastFile) ||
      seen.has(slip.id) ||
      slip.id === control.undelivered
    )
      throw Error("Invalid personal receipt");
    seen.add(slip.id);
    lastDay = slip.day;
    lastFile = slip.file;
    if (control.off || control.suppress === a.id) continue;
    const late = slip.day > o[a.role].through;
    const key = [slip.day, a.role, a.action].join("/");
    const used = spent.get(key) ?? 0,
      before = values[a.role][a.action]!;
    const after = movement(before, slip.usable ? 1 : -1, 0.8, used);
    const delta = round(after - before);
    if (!delta) continue;
    const entry = { ...slip, action: a.action, before, after, delta };
    if (!late && JSON.stringify(entry) !== JSON.stringify(path.credits[cursor++]))
      throw Error("Changed original feedback");
    lessons.push({ ...entry, context: a.context, late });
    values[a.role][a.action] = after;
    spent.set(key, round(used + Math.abs(delta)));
  }
  if (cursor !== path.credits.length) throw Error("Unlinked feedback");
  return { acts, slips: path.slips, lessons };
}

export function recall(prior: Values, lessons: Lesson[], target: Situation, day: number): Values {
  const scores = { ...prior };
  for (const l of lessons) {
    if (l.day >= day || !comparable(l.context, target, true) || scores[l.action] === undefined) continue;
    scores[l.action]! += l.delta * 2 ** (-(day - l.day) / 14);
  }
  for (const k of Object.keys(scores) as Action[]) scores[k] = round(Math.max(-1, Math.min(1, scores[k]!)));
  return scores;
}

// One separate fictional intake at the end of the clock. A request actually
// has to be sent for the other person to have a decision the next day.
export function intake(o: Practice, index: number, lessons: Lesson[]): ScopedAct[] {
  const file = o.end - 1;
  function choose(role: Role, request: Action | null): ScopedAct {
    const day = file + Number(role === "partner"),
      id = "next/" + role + "/" + file;
    const original = context(o, role, request);
    const target = {
      ...original,
      version: JSON.stringify(["new-file", o.report]),
      concern: JSON.stringify(["new-issue", o[role].concern]),
    };
    if (!comparable(original, target, true)) throw Error("Missing new issue");
    const values = recall(o[role].prior, lessons, target, day);
    const choice = probe(
      { actor: target.actor, situation: JSON.stringify([role, target.concern]), day, id },
      "document-policy-v1/" + (index % 64),
      values,
      [],
    );
    const top = Math.max(...Object.values(values));
    return {
      id,
      role,
      file,
      day,
      action: choice.on,
      values,
      draw: choice.draw,
      explore: choice.explore,
      below: values[choice.on]! < top,
      strict: Object.values(values).filter((x) => x === top).length === 1,
      context: target,
    };
  }
  const start = choose("requester", null);
  return start.action === "wait" ? [start] : [start, choose("partner", start.action)];
}
