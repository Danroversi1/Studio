// Matched follow-up on archived, private inputs. No provider or app calls.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { deepStrictEqual as same, ok } from "node:assert";
import { approvalDecision, type PersonalApproval } from "../lib/rehearsal/approval-reading";
import { settlePressure, type ReleaseOpening } from "../lib/rehearsal/pressure-decision";
import type { Condition } from "../lib/rehearsal/release-charter";
import type { RiskReceipt, RiskTrace } from "../lib/rehearsal/known-risk";
import type { Commitment } from "../lib/rehearsal/commitment-reading";
import type { Setup } from "../tests/unit/judgment-fixture";

type World = Setup["world"];
type Decision = NonNullable<ReturnType<typeof approvalDecision>>;
type Archive = {
  fingerprint: string;
  manifest: { files: Record<string, string>; parent: string; ages: number[] };
};
type Row = {
  clock: string;
  strain: number;
  packet: string;
  first: ReturnType<typeof brief>;
  assessment: Decision["assessment"];
  rows: {
    age: number;
    condition: Condition;
    example: {
      index: number;
      draw: number;
      arms: Record<string, ReturnType<typeof brief>>;
      assessment: Decision["assessment"];
    };
  }[];
};
function brief(o: Decision) {
  return {
    decision: o.decision,
    margin: o.margin,
    risk: o.perspective.perceived,
    focus: o.assessment.focus.threat,
    scores: o.scores,
  };
}
const hash = (text: string) => createHash("sha256").update(text).digest("hex");
function check(data: Archive, previous: string) {
  same(data.fingerprint, hash(JSON.stringify(data.manifest)));
  same(data.manifest.parent, hash(previous));
  for (const [file, digest] of Object.entries(data.manifest.files)) {
    ok(/^(docs|scripts|tests|lib)\/[a-z0-9/-]+\.(ts|md)$/.test(file));
    same(hash(readFileSync(file, "utf8")), digest);
  }
}
function replay(p: Setup, schedule: World[], ages: number[], row: Row) {
  const { open } = p,
    { gate, aims, charter } = open;
  const { clock, strain, packet } = row;
  const viewer = {
    ...p.reader,
    stress: p.reader.restStress + strain * (p.reader.threshold - p.reader.restStress),
  };
  const film = p.fixture.viewer.film,
    actor = viewer.id,
    company = gate.company;
  const person = { film, actor, day: 1 };
  const priorities: Commitment[] = [
    { ...person, source: "competition", weight: aims.competition, threat: "delay" },
    { ...person, source: "control", weight: aims.control, threat: "action" },
    { ...person, source: "evidence", weight: aims.evidence, threat: "action" },
    { ...person, source: "service", weight: aims.service, threat: "unmapped" },
  ];
  const inbox = (file: string, trace: RiskTrace[]) => {
    const receipts: RiskReceipt[] = trace.map(({ contribution, ...r }) => ({
      ...r,
      file,
      film,
      actor,
      company,
    }));
    return { film, priorities, flexible: "service", receipts };
  };
  const calendar = (w: World) => ({
    ...w,
    confirmed: ["quiet", "forecastOnly"].includes(clock) ? [] : w.confirmed,
    forecasts: ["quiet", "noForecast"].includes(clock) ? [] : w.forecasts,
  });
  const options = { saturation: clock === "normal" ? 3 : 1 };
  const first = approvalDecision(
    open,
    viewer,
    calendar(p.world),
    "release-test-v1/0",
    inbox(gate.file, row.assessment.evidence.trace),
    options,
  )!;
  same(brief(first), row.first);
  if (!row.rows.length) return [];
  ok(first.released && !first.explore && first.margin >= 0.01);
  return row.rows.map(({ age, condition, example }) => {
    const signed = { actor, company, file: gate.file, film, day: gate.day };
    const outcome = settlePressure(first, condition, signed.day + 4);
    const notice = { ...outcome.receipt!, company, film };
    const exception: PersonalApproval = {
      kind: "exception",
      route: "personal",
      open,
      decision: first,
      notice,
    };
    // Separately labelled counterfactual. Supply an affirmative safety
    // signature, the executive's dated approval and a dispatch tied to it.
    const ordinary: PersonalApproval = {
      kind: "ordinary",
      route: "personal",
      signed,
      open: {
        ...open,
        gate: { ...gate, safety: { by: charter.safety, file: gate.file, day: gate.day, verdict: "clear" } },
      },
      shipped: { ...signed, approvalDay: signed.day },
      notice,
    };
    const day = notice.day + age,
      file = "new-review";
    const next: ReleaseOpening = {
      ...open,
      balance: outcome.ledger,
      gate: {
        ...gate,
        file,
        day,
        deadline: day + 1,
        ready: { file, by: charter.science, day: day - 1 },
        slip: { ...gate.slip, file, day: day - 1, received: day },
      },
    };
    const data = inbox(file, example.assessment.evidence.trace);
    same(example.index, 0);
    const take = (approval: PersonalApproval, meaning = true, other = true) =>
      approvalDecision(
        next,
        viewer,
        calendar(schedule[ages.indexOf(age)]),
        "consequence-memory-v1/0",
        { ...data, approval },
        options,
        { meaning, action: other, calibration: other },
      )!;
    const full = take(exception),
      off = take(exception, false),
      meaning = take(exception, true, false),
      regular = take(ordinary);
    const none = take({ ...exception, notice: undefined });
    same(none, take(ordinary, false));
    same(none, take({ ...ordinary, notice: undefined }));
    same(none, take({ ...ordinary, route: "board" }));
    same(none, take({ ...exception, route: "board" }));
    same(brief(none), example.arms.none);
    same(brief(off), example.arms.ac);
    if (condition !== "clear") {
      same(brief(full), example.arms.acm);
      same(brief(meaning), example.arms.m);
    }
    for (const o of [none, off, full, meaning, regular]) {
      same(o.draw, example.draw);
      same(o.explore, false);
      same(o.scores.confront, none.scores.confront);
      same(o.scores.verify, none.scores.verify);
      same(o.assessment.evidence, none.assessment.evidence);
      same(o.feasibility, true);
      same(o.inputs.deadline, none.inputs.deadline);
    }
    same(regular.assessment.change, 0);
    same(regular.assessment.correction, 0);
    ok(Math.abs(regular.inputs.harm * 2 - full.inputs.harm) < 2e-9);
    ok(Math.abs(regular.inputs.success * 2 - full.inputs.success) < 2e-9);
    const verdict = (x: Decision, y: Decision) =>
      Math.min(x.margin, y.margin) < 0.01 ? "fragile" : x.decision === y.decision ? "same" : "changed";
    return {
      packet,
      strain,
      clock,
      condition,
      age,
      none: brief(none),
      meaning: brief(meaning),
      off: brief(off),
      full: brief(full),
      ordinary: brief(regular),
      inputs: { exception: full.inputs, ordinary: regular.inputs },
      verdicts: {
        meaningOnly: verdict(none, meaning),
        necessity: verdict(off, full),
        ordinary: verdict(none, regular),
      },
    };
  });
}
const files = ["lib/rehearsal/approval-reading.ts", "scripts/approval-trial.ts", "docs/trial-nineteen.md"];
try {
  const [mode, a, b, pin] = process.argv.slice(2);
  const raws = [readFileSync(a, "utf8"), readFileSync(b, "utf8"), readFileSync(0, "utf8")];
  const setup: Setup = JSON.parse(raws[0]).setup;
  const previous: Archive & { schedule: World[] } = JSON.parse(raws[1]);
  const parent: Archive & { rows: Row[] } = JSON.parse(raws[2]);
  check(previous, raws[0]);
  check(parent, raws[1]);
  const manifest = {
    parent: hash(raws[2]),
    files: Object.fromEntries(files.map((f) => [f, hash(readFileSync(f, "utf8"))])),
  };
  const fingerprint = hash(JSON.stringify(manifest));
  if (mode === "freeze") console.log(JSON.stringify({ manifest, fingerprint }, null, 2));
  else if (mode === "run" && pin === fingerprint) {
    const rows = parent.rows.flatMap((row) => replay(setup, previous.schedule, parent.manifest.ages, row));
    console.log(JSON.stringify({ manifest, fingerprint, rows }));
  } else throw Error("Unexpected invocation");
} catch (e) {
  console.error("Check the three archives, controls or protocol.", e instanceof Error ? e.name : "");
  process.exitCode = 1;
}
