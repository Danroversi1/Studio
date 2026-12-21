// Private offline scenario. Availability belongs to the calendar, never to
// a person's reactions. A booking exists before either intake decision.
import { createHash } from "node:crypto";
import { movement, type Action } from "./learning";
import { recordDraw, type Practice } from "./report-practice";
import { comparable, intake, type Lesson, type ScopedAct } from "./situation-memory";

export type Window = 19 | 24;
type Lane = "citation" | "check";
export type Booking = { lane: Lane; due: number };
export type Role = ScopedAct["role"];
export type Notice = { file: number; due: number; completed: number };
export type Copy = { id: string; day: number; usable: boolean; notice?: Notice };
export type Intervention = { role: Role; remove: "credit" | "copy" | "notice" };
export type Shift = { index: number; role: Role; from: Action; to: Action; margin: number };

export function booking(report: string, index: number, file: Window): Booking {
  const bits = createHash("sha256")
    .update(JSON.stringify(["review-booking-v1", report, Math.floor(index / 64), file]))
    .digest()[0];
  return { lane: bits & 1 ? "check" : "citation", due: file + 2 + ((bits >> 1) & 1) };
}

// Only jobs sharing the desk AND its day compete. A queued task is
// actually completed the next day. A public bulletin consumes no desk time.
export function desk(acts: ScopedAct[], job: Booking) {
  const [request, response] = acts;
  if (
    !request ||
    request.role !== "requester" ||
    request.day !== request.file ||
    ![request.day + 2, request.day + 3].includes(job.due)
  )
    throw Error("Invalid opening");
  if (request.action === "wait") {
    if (acts.length !== 1) throw Error("No request");
    return { route: "bulletin" as const, later: true, completed: job.due };
  }
  if (
    acts.length !== 2 ||
    response.role !== "partner" ||
    response.file !== request.file ||
    response.day !== request.day + 1 ||
    response.context.request !== request.action ||
    response.context.actor !== request.context.partner ||
    response.context.partner !== request.context.actor ||
    response.context.version !== request.context.version ||
    (request.action !== "verify" && request.action !== "confront") ||
    (response.action !== "verify" && response.action !== "wait")
  )
    throw Error("Unlinked booking");
  const route: Lane = request.action === "verify" ? "check" : "citation";
  const later = response.action === "wait";
  const workDay = response.day + (later ? 2 : 1);
  const delayed = route === job.lane && workDay === job.due;
  return { route, later, completed: job.due + Number(delayed) };
}

// A single signed closing record per participant. No undisclosed job,
// scheduling draw, other person's priorities, choice or inferred motive.
export function records(acts: ScopedAct[], job: Booking, usable: boolean, control?: Intervention) {
  const { completed } = desk(acts, job);
  const copies: Partial<Record<Role, Copy>> = {};
  for (const a of acts) {
    const remove = control?.role === a.role ? control.remove : undefined;
    if (remove === "copy") continue;
    const copy: Copy = { id: a.id, day: a.file + 4, usable };
    if (completed > job.due && remove !== "notice") copy.notice = { file: a.file, due: job.due, completed };
    copies[a.role] = copy;
  }
  return copies;
}

// The joint goal requires documentation and the booked delivery. A missed
// booking and an empty packet can never charge the actor twice.
export function observe(a: ScopedAct, copy?: Copy): Lesson | undefined {
  if (!copy) return;
  const n = copy.notice;
  if (
    copy.id !== a.id ||
    copy.day !== a.file + 4 ||
    copy.day <= a.day ||
    (n &&
      (n.file !== a.file ||
        n.completed !== n.due + 1 ||
        n.completed > copy.day ||
        n.due < a.file + 2 ||
        (a.context.request === null && a.action === "wait")))
  )
    throw Error("Invalid receipt");
  const before = a.values[a.action]!;
  const after = movement(before, copy.usable && !n ? 1 : -1, 0.8, 0);
  const delta = Math.round((after - before) * 1e9) / 1e9;
  if (!delta) return;
  return {
    id: a.id,
    file: a.file,
    day: copy.day,
    role: a.role,
    action: a.action,
    context: a.context,
    usable: copy.usable,
    before,
    after,
    delta,
    late: false,
  };
}

export function issue(o: Practice, index: number, file: Window, lessons: Lesson[]) {
  // Two linked but distinct fictional issues, with distinct report and
  // concern keys. Neither modifies the original Practice.
  const key = (v: string) => JSON.stringify(["timed-issue-v1", file, v]);
  return intake(
    {
      ...o,
      end: file + 1,
      report: key(o.report),
      requester: { ...o.requester, concern: key(o.requester.concern) },
      partner: { ...o.partner, concern: key(o.partner.concern) },
    },
    index,
    lessons,
  );
}

export function complete(
  o: Practice,
  index: number,
  file: Window,
  acts: ScopedAct[],
  control?: Intervention,
) {
  const job = booking(o.report, index, file);
  const { route, later, completed } = desk(acts, job);
  const usable = recordDraw(o.report, Math.floor(index / 64), file, route, later) < 0.5;
  const copies = records(acts, job, usable, control);
  const lessons = acts.flatMap((a) => {
    if (control?.role === a.role && control.remove === "credit") return [];
    const l = observe(a, copies[a.role]);
    return l ? [l] : [];
  });
  return { job, completed, copies, lessons };
}
export const deliberate = (a: ScopedAct) =>
  !a.explore && a.strict && !a.below && a.values[a.action] === Math.max(...Object.values(a.values));
export function margin(a: ScopedAct) {
  const [x, y] = Object.values(a.values).sort((a, b) => b - a);
  return Math.round((x - y) * 1e9) / 1e9;
}
export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
export function matched(a: ScopedAct, b?: ScopedAct) {
  return (
    !!b &&
    comparable(a.context, b.context) &&
    a.file === b.file &&
    a.id === b.id &&
    a.role === b.role &&
    a.day === b.day &&
    a.draw === b.draw &&
    a.explore === b.explore &&
    same(Object.keys(a.values), Object.keys(b.values))
  );
}
export function shift(index: number, on: ScopedAct[], base: ScopedAct[]): Shift | "same" | "ambiguous" {
  for (const [i, a] of on.entries()) {
    const b = base[i];
    if (!matched(a, b)) throw Error("Unmatched issue");
    if (a.action === b.action) continue;
    if (!deliberate(a) || !deliberate(b)) return "ambiguous";
    return { index, role: a.role, from: b.action, to: a.action, margin: Math.min(margin(a), margin(b)) };
  }
  if (on.length !== base.length) throw Error("Unmatched delivery");
  return "same";
}
