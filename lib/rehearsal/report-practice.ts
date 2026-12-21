// Offline branch after a dated encounter. This is an administrative public
// record exercise, not the private retest or the characters' correspondence.
import { createHash } from "node:crypto";
import { castDrafts } from "./cast-transfer";
import { movement, probe, type Action, type Policy, type Values } from "./learning";
import { reportEncounter, type ReportSelection } from "./report-encounter";
import type { Run, Seed } from "./types";

type Role = "requester" | "partner";
type Route = "check" | "citation" | "bulletin";
export type Regime = "neutral" | "late" | "early";
export type Participant = {
  actor: string;
  concern: string;
  through: number;
  prior: Values;
  days: number[];
  source: "dated" | "witnessed";
};
export type Practice = {
  report: string;
  start: number;
  end: number;
  requester: Participant;
  partner: Participant;
};
export type Binding = { report: string; day: number; policy: Policy };

export function practiceOpening(
  seed: Seed,
  run: Run,
  select: ReportSelection,
  binding?: Binding,
): Practice | undefined {
  const meeting = reportEncounter(seed, run, select);
  if (!meeting) return;
  const drafts = castDrafts(seed, run, meeting.day);
  const end = seed.day + 29;
  function participant(actor: string, concern: string, role: Role): Participant | undefined {
    const question = seed.actors.find((a) => a.id === actor)?.concerns.find((c) => c.id === concern);
    if (!question?.test.trim() || !Number.isFinite(question.fade) || question.fade < 0) return;
    const through = question.fade
      ? Math.min(end, seed.day + Math.ceil(question.intensity / question.fade) - 1)
      : end;
    const dated = binding?.policy.actor === actor ? binding : undefined;
    const rows = drafts.find((d) => d.actor === actor)?.leanings.filter((l) => l.concern === concern) ?? [];
    const days = dated ? [dated.day] : rows.flatMap((r) => r.days).sort((a, b) => a - b);
    const scores: Values = dated?.policy.prior ?? Object.fromEntries(rows.map((r) => [r.action, r.value]));
    if (scores.verify === undefined || !days.length) return;
    const prior: Values = { wait: scores.wait ?? 0, verify: scores.verify };
    if (role === "requester" && scores.confront !== undefined) prior.confront = scores.confront;
    if (Object.values(prior).some((v) => !Number.isFinite(v) || Math.abs(v) > 1))
      throw Error("Invalid preference");
    return { actor, concern, through, prior, days, source: dated ? "dated" : "witnessed" };
  }
  if (
    binding &&
    (binding.report !== meeting.report ||
      !binding.policy.situation.trim() ||
      binding.policy.actor !== meeting.requester ||
      !Number.isSafeInteger(binding.day) ||
      binding.day < 1 ||
      binding.day > meeting.day)
  )
    throw Error("Wrong opening policy");
  const requester = participant(meeting.requester, meeting.requesterConcern, "requester");
  const partner = participant(meeting.partner, meeting.partnerConcern, "partner");
  if (requester && partner)
    return { report: meeting.report, start: meeting.day + 1, end, requester, partner };
}

export type Act = {
  id: string;
  role: Role;
  file: number;
  day: number;
  action: Action;
  values: Values;
  draw: number;
  explore: boolean;
  below: boolean;
  strict: boolean;
};
// An actor's own dated filing slip. No peer choices or hidden alternative results.
export type Slip = {
  id: string;
  role: Role;
  file: number;
  day: number;
  usable: boolean;
};
export type Credit = Slip & { action: Action; before: number; after: number; delta: number };
export type Path = { acts: Act[]; slips: Slip[]; credits: Credit[] };
export type Control = { off?: boolean; suppress?: string; undelivered?: string; archiveOnly?: boolean };
export const sampleSize = 64 * 64;
export const regimes = ["neutral", "late", "early"] as const;
const round = (n: number) => Math.round(n * 1e9) / 1e9;
const roles = ["requester", "partner"] as const;

export function recordDraw(report: string, calendar: number, file: number, route: Route, late: boolean) {
  return (
    createHash("sha256")
      .update(JSON.stringify(["document-window-v1", report, calendar, file, route, late]))
      .digest()
      .readUInt32BE() /
    2 ** 32
  );
}

// Independent calendars and choice streams. Never use a different index
// simply because a packet was absent. Same report and slot, same content.
export function practice(o: Practice, index: number, regime: Regime, control: Control = {}): Path {
  if (
    !Number.isSafeInteger(index) ||
    index < 0 ||
    index >= sampleSize ||
    !regimes.includes(regime) ||
    o.requester.actor === o.partner.actor
  )
    throw Error("Bad practice cell");
  const calendar = Math.floor(index / 64);
  const seed = "document-policy-v1/" + (index % 64);
  const values = { requester: { ...o.requester.prior }, partner: { ...o.partner.prior } };
  const acts: Act[] = [],
    slips: Slip[] = [],
    credits: Credit[] = [];
  const pending = new Map<number, Slip[]>();
  const applied = new Set<string>();
  const log = new Map<string, Act>();
  const schedule = (act: Act, day: number, usable: boolean) => {
    if (control.archiveOnly || act.id === control.undelivered || day > o.end) return;
    const arrivals = pending.get(day) ?? [];
    arrivals.push({ id: act.id, file: act.file, day, role: act.role, usable });
    pending.set(day, arrivals);
  };
  function available(file: number, route: Route, late: boolean) {
    const threshold = regime === "neutral" ? 0.5 : (regime === "late") === late ? 0.75 : 0.25;
    return recordDraw(o.report, calendar, file, route, late) < threshold;
  }
  function choose(role: Role, day: number, file: number) {
    const { actor, concern } = o[role];
    const id = role + "/" + file;
    const scores = { ...values[role] };
    const c = probe({ actor, situation: JSON.stringify([role, concern]), id, day }, seed, scores, []);
    const action = c.on,
      top = Math.max(...Object.values(scores));
    const act: Act = {
      id,
      role,
      file,
      day,
      action,
      values: scores,
      draw: c.draw,
      explore: c.explore,
      below: scores[action]! < top,
      strict: Object.values(scores).filter((v) => v === top).length === 1,
    };
    acts.push(act);
    log.set(id, act);
    return act;
  }
  let request: Act | undefined;
  for (let day = o.start; day <= o.end; day++) {
    const incoming = request;
    request = undefined;
    if (day <= o.requester.through && day + 4 <= o.end && (!control.archiveOnly || day === o.start)) {
      const filing = choose("requester", day, day);
      if (filing.action === "wait") schedule(filing, day + 3, available(day, "bulletin", true));
      else request = filing;
    }
    if (incoming && day <= o.partner.through) {
      const response = choose("partner", day, incoming.file);
      const later = response.action === "wait";
      const route = incoming.action === "confront" ? "citation" : "check";
      const usable = available(incoming.file, route, later);
      const finish = day + (later ? 2 : 1);
      schedule(response, finish, usable);
      schedule(incoming, finish + 1, usable);
    }
    // Act first. A receipt cannot change another decision on its arrival day.
    const spent = new Map<string, number>();
    for (const slip of (pending.get(day) ?? []).sort((a, b) => a.file - b.file)) {
      const act = log.get(slip.id);
      if (!act || act.day >= day || act.role !== slip.role || applied.has(slip.id))
        throw Error("Invalid receipt");
      applied.add(slip.id);
      slips.push(slip);
      if (control.off || control.suppress === act.id || day > o[act.role].through) continue;
      const key = act.role + "/" + act.action;
      const before = values[act.role][act.action]!,
        used = spent.get(key) ?? 0;
      const after = movement(before, slip.usable ? 1 : -1, 0.8, used);
      const delta = round(after - before);
      if (!delta) continue;
      credits.push({ ...slip, action: act.action, before, after, delta });
      values[act.role][act.action] = after;
      spent.set(key, round(used + Math.abs(delta)));
    }
  }
  return { acts, slips, credits };
}

// Upper bound on capacity, not a forecast. A strict gap equal to the
// entire movement budget can only tie, even with ideal outcomes.
export function capacity(o: Practice) {
  return roles.map((role) => {
    const person = o[role];
    const ranked = Object.values(person.prior).sort((a, b) => b - a);
    const gap = round(ranked[0] - ranked[1]);
    const first = o.start + Number(role === "partner");
    const last =
      role === "requester"
        ? Math.min(person.through, o.end - 4)
        : Math.min(person.through, o.requester.through + 1, o.end - 3);
    const minLag = role === "requester" ? 3 : 1;
    return {
      role,
      gap,
      minimumSingleActionCredits: Math.floor(gap * 20) + 1,
      maxEarlierFiles: Math.max(0, last - first - minLag),
      first,
      last,
    };
  });
}
