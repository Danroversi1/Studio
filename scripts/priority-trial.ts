// Private hypothetical transfer. Inputs are the approved policy record and
// an independent dated objective binding. All output is local.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { explainRecall } from "../lib/rehearsal/receipt-trace";
import { weightedReceipt } from "../lib/rehearsal/priority-cost";
import { practice, sampleSize, type Practice } from "../lib/rehearsal/report-practice";
import { checkCost } from "../lib/rehearsal/cost-trial";
import { issue, complete, shift, same, type Intervention } from "../lib/rehearsal/workload";
import { bind, type ScopedAct } from "../lib/rehearsal/situation-memory";
import { datedPriorities, type Priority } from "../lib/rehearsal/undertaking";
import type { Policy } from "../lib/rehearsal/learning";
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const files = [
  "docs/priority-trial.md",
  "scripts/priority-trial.ts",
  ...[
    "receipt-trace",
    "priority-cost",
    "undertaking",
    "cost-trial",
    "report-practice",
    "situation-memory",
    "workload",
    "learning",
  ].map((x) => "lib/rehearsal/" + x + ".ts"),
];
type Input = {
  opening: {
    policies: Policy[];
    observations: { actor: string; outcome: string; day: number; text: string }[];
  };
  freeze: {
    policies: Policy[];
    situation: string;
    subjects: { id: string; commitments?: { id: string; weight: number }[] }[];
  };
  policyRecordSHA256: string;
};
function prepare(input: Input, priorities: Priority[]) {
  const { freeze, opening } = input;
  if (
    hash(JSON.stringify(freeze) + "\n") !== input.policyRecordSHA256 ||
    !same(opening.policies, freeze.policies) ||
    opening.policies.length !== 2
  )
    throw Error("Changed policy");
  const [a, b] = opening.policies;
  const subject = freeze.subjects.find((x) => x.id === a.actor);
  const objectives = datedPriorities(priorities, a.actor, 3);
  for (const aim of ["timeliness", "evidence"]) {
    const binding = objectives.find((p) => p.serves === aim);
    if (
      !binding ||
      !subject?.commitments?.some((c) => c.id === binding.source && c.weight === binding.weight)
    )
      throw Error("Unverified objective");
  }
  if (!datedPriorities(priorities, b.actor, 3).some((p) => p.serves === "evidence"))
    throw Error("Missing supporting evidence");
  const observed = opening.observations.find(
    (r) =>
      r.actor === a.actor &&
      r.day === 1 &&
      r.outcome &&
      r.text.trim() &&
      opening.observations.some(
        (s) => s.actor === b.actor && s.outcome === r.outcome && s.text === r.text && s.day === 2,
      ),
  );
  if (!observed || a.actor === b.actor) throw Error("Missing public encounter");
  const participant = (p: Policy, lead: boolean) => {
    if (
      p.situation !== freeze.situation ||
      p.prior.verify === undefined ||
      p.prior.wait === undefined ||
      (lead && p.prior.confront === undefined)
    )
      throw Error("Missing action evidence");
    return {
      actor: p.actor,
      concern: JSON.stringify([p.actor, p.situation]),
      through: 30,
      prior: { wait: p.prior.wait, verify: p.prior.verify, ...(lead ? { confront: p.prior.confront } : {}) },
      days: [1],
      source: "dated" as const,
    };
  };
  return {
    start: 3,
    end: 30,
    report: observed.outcome,
    requester: participant(a, true),
    partner: participant(b, false),
  };
}
const brief = (a: ScopedAct) => ({
  action: a.action,
  day: a.day,
  strict: a.strict && !a.explore,
  values: a.values,
  draw: a.draw,
});
function cell(o: Practice, index: number, priorities: Priority[]) {
  const initial = { ...o, end: 18 },
    h = bind(initial, practice(initial, index, "neutral"));
  const first = issue(o, index, 19, h.lessons),
    reset = issue(o, index, 19, []),
    change = shift(index, first, reset);
  function run(joint: boolean, control?: Intervention) {
    const original = complete(o, index, 19, first, control);
    const lessons = first.flatMap((a) => {
      if (control?.role === a.role && control.remove === "credit") return [];
      const item = weightedReceipt(a, original.copies[a.role], priorities, joint && a.role === "requester");
      return item?.lesson ? [item.lesson] : [];
    });
    const next = issue(o, index, 24, [...h.lessons, ...lessons]);
    // Later delivery is descriptive. No further choice consumes a second lesson.
    const last = { ...complete(o, index, 24, next), lessons: [] };
    return { first, result: { ...original, lessons }, next, last };
  }
  const joint = run(true),
    privateOnly = run(false);
  const delayed = !!joint.result.copies.requester?.notice;
  const eligiblePacket = delayed && joint.result.copies.requester?.usable;
  const credit = joint.result.lessons.find((l) => l.role === "requester");
  const check =
    eligiblePacket && credit && credit.delta < 0
      ? checkCost(joint, "requester", (c) => run(true, c))
      : undefined;
  if (
    !same(joint.result.copies, privateOnly.result.copies) ||
    (delayed && !same(privateOnly.next, run(true, { role: "requester", remove: "notice" }).next)) ||
    (!delayed && !same(joint.next, privateOnly.next))
  )
    throw Error("Invalid scope control");
  const changed = typeof change === "object" && change.role === "requester";
  const eligible = changed && !!check && "suppressed" in check && check.reason !== "tie";
  const returned = eligible && check?.reason === "isolated" && joint.next[0].action === reset[0].action;
  const strong = returned && typeof change === "object" && change.margin >= 0.01 && check!.margin! >= 0.01;
  const why = changed
    ? explainRecall(o.requester.prior, h.lessons, first[0].context, 19, first[0].action, reset[0].action)
    : undefined;
  return {
    index,
    why,
    first: brief(first[0]),
    reset: brief(reset[0]),
    notice: joint.result.copies.requester,
    joint: brief(joint.next[0]),
    privateOnly: brief(privateOnly.next[0]),
    changed,
    eligible,
    returned,
    strong,
    check,
  };
}
function study(o: Practice, priorities: Priority[]) {
  const ledgers: string[] = [],
    rows: ReturnType<typeof cell>[] = [];
  let primary,
    changes = 0,
    delays = 0,
    usableDelayed = 0;
  const traces: unknown[] = [];
  for (let block = 1; block <= 4; block++) {
    const world = { ...o, report: JSON.stringify(["priority-calendar-v1", block, o.report]) };
    const digest = createHash("sha256");
    for (let i = 0; i < sampleSize; i++) {
      const r = cell(world, i, priorities);
      r.index += (block - 1) * sampleSize;
      if (!r.index) primary = r;
      if (r.changed) {
        changes++;
        traces.push([r.index, r.why]);
      }
      if (r.notice?.notice && r.notice.usable) usableDelayed++;
      if (r.notice?.notice) delays++;
      if (r.eligible) rows.push(r);
      digest.update(JSON.stringify(r) + "\n");
    }
    ledgers.push(digest.digest("hex"));
  }
  const count = (items: typeof rows) => ({
    paths: items.length,
    calendars: new Set(items.map((r) => Math.floor(r.index / 64))).size,
    streams: new Set(items.map((r) => r.index % 64)).size,
  });
  return {
    total: sampleSize * 4,
    changes,
    delays,
    usableDelayed,
    traces,
    eligible: count(rows),
    returns: count(rows.filter((r) => r.returned)),
    strong: count(rows.filter((r) => r.strong)),
    primary,
    ledgers,
    rows,
  };
}
try {
  const [mode, source, pin] = process.argv.slice(2);
  const raw = readFileSync(0, "utf8"),
    data = readFileSync(source, "utf8");
  const priorities: Priority[] = JSON.parse(data).priorities;
  const opening = prepare(JSON.parse(raw), priorities);
  const freeze = {
    policy: hash(raw),
    bindings: hash(data),
    files: Object.fromEntries(files.map((f) => [f, hash(readFileSync(f, "utf8"))])),
  };
  const fingerprint = hash(JSON.stringify(freeze));
  if (mode === "freeze") console.log(JSON.stringify({ freeze, fingerprint }, null, 2));
  else if (mode === "run" && pin === fingerprint)
    console.log(JSON.stringify({ freeze, fingerprint, ...study(opening, priorities) }));
  else throw Error("Check freeze");
} catch (err) {
  console.error(
    "Stopped. Check policy, bindings, shared encounter and controls.",
    err instanceof Error && /^[A-Za-z ]+$/.test(err.message) ? err.message : "",
  );
  process.exitCode = 1;
}
