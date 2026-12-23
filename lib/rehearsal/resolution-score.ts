import { counts } from "./cancellation-log";
import { provenDelays, provenProtection } from "./resolution-proof";
import { replayReport } from "./resolution-replay";
import { days } from "./horizon-world";
import { isDeepStrictEqual as same } from "node:util";
import { fingerprint } from "./emergence-opening";
import { keyOf, scopeOf } from "./route-experience";
import { playResolution, type Arm, type Decision } from "./resolution-play";
import { sources } from "./exploration-scan";
import type { Scan } from "./resolution-scan";
import type { ResolutionWorld as World } from "./resolution-world";

const epsilon = 1e-8;
function lead(scores: Decision["ranked"], move: string) {
  return scores[move] - Math.max(...Object.keys(scores).filter(m => m !== move).map(m => scores[m]));
}

function find(arm: Arm, x: Decision) {
  return arm.choices.find(c => c.visible && c.eligible && keyOf(c.act) === keyOf(x.act));
}

function context(c: Decision) {
  const { move: _, ...owner } = c.act;
  return [owner, c.basis, c.order, c.incoming, c.before, c.evidence, c.proposal, c.trial, c.lapse];
}

// Compare the history as it stood at the actual decision. A response may
// already have a new observation today, even though it cannot use it yet.
function prefix(arm: Arm, c: Decision, threadOnly = false) {
  const include = (kind: string) => !threadOnly || kind === c.act.kind;
  return [
    arm.choices.slice(0, arm.choices.indexOf(c)).filter(x => include(x.act.kind)).map(x => [x.act, x.visible, x.basis, x.proposal, x.trial, x.lapse]),
    arm.receipts.slice(0, c.receipts).filter(x => include(x.source.kind)),
    include("home") ? arm.visits.slice(0, c.visits) : [],
    include("home") ? arm.replies.filter(r => r.request.day < c.act.day) : [],
    include("home") ? arm.evenings.filter(e => e.day < c.act.day).map(e => e.notices) : [],
    arm.log.filter(l => include(l.owner.kind) && l.day < c.act.day),
  ];
}

export function evenings(day: number, on: Arm, off: Arm, isolated: Arm, minus: Arm) {
  let contact = false;
  for (let d = day + 1; d <= days; d++) {
    const arms = [on, off, isolated, minus];
    // A lapse in the afternoon can directly affect the evening via carry.
    // Never use a day with a forced exploration as proof of a later change.
    if (arms.some(r => r.choices.some(x => x.act.day === d && (x.trial || x.lapse)))) continue;
    const [a, b, c, e] = arms.map(r =>
      r.acts.filter(x => x.day === d && x.kind === "home").map(x => [x.actor, x.partner, x.move]));
    if (same(a, b) || !same(b, c) || !same(b, e)) continue;
    // A closing reply is part of its existing contact. It cannot create a
    // second encounter or substitute for a changed two-way exchange.
    if (a.length === 2 && b.length === 2) return { evening: true, contact };
    contact = true;
  }
  return { evening: false, contact };
}

// Only a dated settlement in both arms has a comparable home outcome.
// A lost encounter, another request, or an unaccepted offer proves nothing.
function progress(x: Decision, on: Arm, off: Arm, isolated: Arm, minus: Arm) {
  const [a,b,c,d] = [on, off, isolated, minus].map(arm => {
    const r = arm.receipts.find(t => keyOf(t.source) === keyOf(x.act) && t.day > x.act.day);
    return r && (r.outcome === "together" || r.outcome === "broken") &&
      [r.day, r.outcome, arm.visits.filter(v => v.day === r.day)];
  });
  if (!a || !b || !same(b,c) || !same(b,d)) return "unknown";
  return a[1] === b[1] ? "unchanged" : a[1] === "together" ? "helped" : "hurt";
}

function proof(w: World, on: Arm, off: Arm, x: Decision, base: Decision) {
  const id = keyOf(x.act);
  const restores = (arm: Arm) => {
    const y = find(arm, x);
    return y && same(y.act, base.act) && same(context(y), context(base)) && same(prefix(arm,y),prefix(on,x));
  };
  const isolated = playResolution(w, true, { ignoreAt: id });
  if (!restores(isolated)) return;
  const before = on.updates.slice(0, x.updates);
  const traces = [];
  for (const u of before) {
    if (u.target !== "route" || !u.delta || u.day >= x.act.day || u.day <= x.act.day - 30 || scopeOf(u.source) !== scopeOf(x.act)) continue;
    const minus = playResolution(w, true, { omit: keyOf(u.source) });
    if (!restores(minus)) continue;
    const until = find(minus, x)!.updates;
    if (!same(minus.updates.slice(0, until), before.map(v => v === u ? { ...v, delta: 0 } : v))) continue;
    if (!on.acts.includes(u.source) || !x.evidence.some(e => e.source === u.source && e.day === u.day))
      throw Error("Unlinked credit");
    const origin = on.choices.find(c => c.act === u.source);
    if (!origin?.visible) throw Error("Unwitnessed credit");
    traces.push({ fromLapse: !!origin.lapse, fromProposal: origin.trial, day: x.act.day, role: x.act.role, kind: x.act.kind, receiptDay: u.day,
      from: base.act.move, to: x.act.move, outcome: u.outcome, risk: u.outcome === "silence",
      strict: lead(base.before, base.act.move) > epsilon && lead(x.ranked, x.act.move) > epsilon,
      ...evenings(x.act.day, on, off, isolated, minus), later: progress(x, on, off, isolated, minus) });
  }
  return traces.find(t => t.evening) ?? traces.find(t => t.contact) ?? traces[0];
}

export function compareCell(w: World, off: Arm) {
  if (off.updates.length) throw Error("Expected an unrated control");
  const on = playResolution(w, true);
  // The same recordings bind at the same opening. A missed opportunity
  // later can change consumption. Unequal contexts never earn causal credit.
  const formed = (arm: Arm) => arm.log.filter(l => l.event === "formed");
  if (!same(formed(on),formed(off))) throw Error("Changed opening intentions");
  const differences = on.choices.flatMap(c => {
    const other = off.choices.find(y => keyOf(y.act) === keyOf(c.act));
    if (!other) return [];
    if (!c.visible || !other.visible || c.act.move === other.act.move) return [];
    return [{ day: c.act.day, role: c.act.role, kind: c.act.kind, from: other.act.move, to: c.act.move,
      exploration: !!(c.trial || c.lapse || other.trial || other.lapse),
      tiedControl: lead(other.before, other.act.move) <= epsilon,
      tiedLearned: lead(c.ranked, c.act.move) <= epsilon }];
  });
  const diagnostics = { reinforced: 0, weakened: 0, unchanged: 0, singleTactic: 0, closestAfter: null as number | null };
  const traces = on.choices.flatMap(x => {
    const base = find(off, x);
    if (!x.visible || !x.eligible || !base || !same(context(x), context(base)) ||
        !same(prefix(on,x,true),prefix(off,base,true))) return [];
    if (x.evidence.length) {
      const before = lead(base.before, base.act.move);
      const after = lead(x.ranked, base.act.move);
      if (after > before + epsilon) diagnostics.reinforced++;
      else if (after < before - epsilon) diagnostics.weakened++;
      else diagnostics.unchanged++;
      const previous = off.acts.filter(a => scopeOf(a) === scopeOf(base.act) && a.day < base.act.day);
      if (new Set(previous.map(a => a.move)).size === 1) diagnostics.singleTactic++;
      diagnostics.closestAfter = Math.min(diagnostics.closestAfter ?? Infinity, Math.round(after * 1000) / 1000);
    }
    if (base.act.move === x.act.move) return [];
    const t = proof(w, on, off, x, base);
    return t ? [t] : [];
  });
  const activityOn = counts(on);
  const timing = provenDelays(w,off,on);
  return { activityOn, replay:replayReport(w,on), timing, protection:provenProtection(w,on), diagnostics, differences, traces, exploration: sources(on), lessons: on.updates.filter(u => u.delta).length,
    changed: !same(on.acts, off.acts), attendanceChanged: !same(on.visits, off.visits),
    initiator: traces.some(t => t.role === "initiator" && t.strict),
    responder: traces.some(t => t.role === "responder" && t.strict),
    tie: traces.some(t => !t.strict), contact: traces.some(t => t.strict && t.contact),
    strict: traces.some(t => t.strict), pass: traces.some(t => t.strict && t.evening) };
}

export function scoreResolution({ runs, summary }: Scan) {
  if (!summary.eligible || !summary.rows.some(r => r.under40) || !runs.length ||
      runs.length !== summary.rows.length) throw Error("Closed control gate");
  if (fingerprint(runs.map(r => [r.w, r.agenda])) !== summary.agendas ||
      fingerprint(runs.map(r => [r.original, r.opportunities, r.off])) !== summary.controls ||
      runs.some(r => !same(playResolution(r.w, false), r.off))) throw Error("Control drift");
  const cells = runs.map(({ w, off }, i) => ({ group: summary.rows[i].group, ...compareCell(w, off) }));
  const groups = Array.from({ length: summary.datedThreads }, (_, i) => {
    const members = cells.filter(c => c.group === i + 1);
    if (!members.length) throw Error("Empty history group");
    const all = (key: "strict" | "initiator" | "responder" | "pass") => members.every(c => c[key]);
    return { group: i + 1, calendars: members.length, split: members.some(c => !same(c.traces, members[0].traces)),
      initiator: all("initiator"), responder: all("responder"), strict: all("strict"), pass: all("pass") };
  });
  const passed = groups.filter(g => g.pass).length, needed = Math.ceil(7 * groups.length / 10);
  return { fixture: summary.fixture, condition:summary.condition, mode: "paired", controls: summary.controls,
    n: groups.length, passed, needed, pass: passed >= needed, groups, cells, digest: fingerprint(cells) };
}
