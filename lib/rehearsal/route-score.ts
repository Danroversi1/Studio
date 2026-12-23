import { isDeepStrictEqual as same } from "node:util";
import { fingerprint } from "./emergence-opening";
import { playRoutes, scope, type Arm, type Choice, type Credit, type World } from "./route-play";
import type { Scan } from "./route-scan";

const performed = (arm: Arm, id: string) => arm.choices.find(c => c.visible && c.act.id === id);
const unique = (c: Choice) => c.ranked[0].score - c.ranked[1].score > 1e-8;
function context(c: Choice) {
  const { move: _, ...owner } = c.act;
  return [owner, c.before, c.incoming, c.evidence];
}
function prior(arm: Arm, id: string) {
  return arm.choices.slice(0, arm.choices.findIndex(c => c.act.id === id)).map(c => [c.act, c.visible] as const);
}

function laterEvening(day: number, on: Arm, off: Arm, isolated: Arm, minus: Arm) {
  let contact = false;
  for (let d = day + 1; d <= 30; d++) {
    const [a, b, c, e] = [on, off, isolated, minus].map(r =>
      r.acts.filter(x => x.day === d && x.kind === "home").map(x => [x.actor, x.partner, x.move]));
    if (same(a, b) || !same(b, c) || !same(b, e)) continue;
    if (a.length && b.length) return { evening: true, contact };
    contact = true;
  }
  return { evening: false, contact };
}

// A later, linked concrete proposal is observable. No receipt, ambiguous
// silence, an immediate answer or inconsistent replays leave progress unknown.
function progress(choice: Choice, on: Arm, off: Arm, isolated: Arm, minus: Arm) {
  const { id, day, aim } = choice.act;
  const [a, b, c, d] = [on, off, isolated, minus].map(r => {
    const x = r.receipts.find(t => t.source.id === id && t.day > day && t.witness);
    return x && [x.day, x.signal];
  });
  if (!a || !b || !same(b, c) || !same(b, d)) return "unknown";
  const milestone = aim === "date" ? "plan" : "test";
  return (a[1] === milestone) === (b[1] === milestone) ? "unchanged" :
    a[1] === milestone ? "helped" : "hurt";
}

function trace(w: World, on: Arm, off: Arm, move: Choice) {
  const { id, day, role, kind } = move.act;
  const base = performed(off, id);
  if (!move.visible || !move.eligible || !base || !base.eligible ||
      base.act.move === move.act.move || !same(context(base), context(move))) return;
  const earlier = (arm: Arm) => prior(arm, id).filter(([a]) =>
    a.kind === kind);
  if (!same(earlier(on), earlier(off))) return;
  const restored = (r: Arm) => {
    const x = performed(r, id);
    return x && same(x.act, base.act) && same(context(x), context(base)) &&
      same(prior(r, id), prior(on, id));
  };
  const isolated = playRoutes(w, true, { ignoreAt: id });
  if (!restored(isolated)) return;
  const relevant = (x: Credit) => x.day < day && scope(x.source) === scope(move.act);
  const proofs = [];
  for (const credit of on.credits.filter(relevant)) {
    if (!credit.delta) continue;
    const source = credit.source.id;
    const minus = playRoutes(w, true, { omitSource: source });
    // The receipt and all other applicable credits must survive intact.
    // Freed cap that changes another update is not a one-lesson proof.
    if (!restored(minus) || !same(minus.credits.filter(relevant), on.credits.filter(relevant)
      .map(x => x.source.id === source ? { ...x, omitted: true, delta: 0 } : x))) continue;
    if (!same(performed(on, source)?.act, credit.source) || !move.evidence.some(e => e.source.id === source))
      throw Error("Unwitnessed update");
    proofs.push({ day, kind, role, from: base.act.move, to: move.act.move, receiptDay: credit.day,
      signal: credit.signal, risk: credit.confidence <= 0.25, strict: unique(base) && unique(move),
      ...laterEvening(day, on, off, isolated, minus), outcome: progress(move, on, off, isolated, minus) });
  }
  // One decision counts once. Prefer a full causal chain over an isolated switch.
  return proofs.find(p => p.evening) ?? proofs.find(p => p.contact) ?? proofs[0];
}

export function scoreCell(w: World, off: Arm) {
  const on = playRoutes(w, true);
  const traces = on.choices.flatMap(c => {
    const t = trace(w, on, off, c);
    return t ? [t] : [];
  });
  return { traces, changed: !same(on.acts, off.acts), lessons: on.credits.filter(c => c.delta).length,
    initiator: traces.some(t => t.role === "initiator" && t.strict),
    responder: traces.some(t => t.role === "responder" && t.strict),
    ties: traces.some(t => !t.strict), risk: traces.some(t => t.risk),
    contact: traces.some(t => t.strict && t.contact),
    strict: traces.some(t => t.strict), pass: traces.some(t => t.strict && t.evening) };
}

export function scoreRoutes({ runs, summary }: Scan) {
  if (!summary.eligible) throw Error("No supported positive lead below cap");
  const cells = runs.map(({ w, off }, i) => ({ group: summary.rows[i].group, ...scoreCell(w, off) }));
  const groups = Array.from({ length: summary.datedThreads }, (_, i) => {
    const members = cells.filter(c => c.group === i + 1);
    const all = (key: "strict" | "initiator" | "responder" | "pass") =>
      members.length > 0 && members.every(c => c[key]);
    return { group: i + 1, calendars: members.length, split: members.some(c => !same(c.traces, members[0].traces)),
      initiator: all("initiator"), responder: all("responder"), strict: all("strict"), pass: all("pass") };
  });
  const passed = groups.filter(g => g.pass).length, needed = Math.ceil(7 * groups.length / 10);
  return { fixture: summary.fixture, mode: "paired", controls: summary.controls, n: groups.length, passed,
    needed, pass: passed >= needed, groups, cells, digest: fingerprint(cells) };
}
