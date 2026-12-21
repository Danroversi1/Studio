// Offline extension of one named alternate. All materials are private.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { rivalTape } from "../tests/unit/rival-fixture";
import { date } from "../tests/unit/standing-fixture";
import { replayWatch } from "../lib/rehearsal/concern-watch";
import { launchCalendar } from "../lib/rehearsal/launch-calendar";
import { managedMarkets, type MarketEvent } from "../lib/rehearsal/managed-markets";
import {
  decideRelease,
  settle,
  learnRelease,
  type Charter,
  type Gate,
  type Mandate,
} from "../lib/rehearsal/release-charter";
import type { Policy } from "../lib/rehearsal/learning";
import type { Copy } from "../lib/rehearsal/workload";
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
function requireSame(a: unknown, b: unknown) {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw Error("Unmatched arm");
}
type Material = {
  freeze: {
    firstDay: number;
    policies: Policy[];
    subjects: { id: string; commitments?: { seq: number; weight: number }[] }[];
  };
  policyRecordSHA256: string;
};
type Assignment = {
  role: number;
  competition: number;
  control: number;
  service: number;
  evidence: number;
  alternate: number;
};
type Parent = {
  original: { returns: { index: number; record: { copies: { partner: Copy; requester: Copy } } }[] }[];
};
// Bind an externally frozen, private source map. Role assignment, dates,
// weights and the earlier alternate are fixed before any outcomes.
function premise(p: Material, r: Parent, m: Assignment) {
  requireSame(p.policyRecordSHA256, digest(JSON.stringify(p.freeze) + "\n"));
  if (p.freeze.firstDay !== 1 || !Number.isSafeInteger(m.role)) throw Error("Missing sources");
  const policy = p.freeze.policies[m.role],
    person = p.freeze.subjects.filter((v) => v.id === policy.actor);
  if (person.length !== 1 || new Set([m.control, m.competition, m.evidence, m.service]).size !== 4)
    throw Error("Sources");
  function weight(seq: number) {
    const rows = person[0].commitments?.filter((x) => x.seq === seq);
    if (!rows || rows.length !== 1) throw Error("Missing source");
    return rows[0].weight;
  }
  const { verify, confront, escalate } = policy.prior;
  const aims: Mandate = {
    prior: { verify, confront, escalate },
    control: weight(m.control),
    competition: weight(m.competition),
    evidence: weight(m.evidence),
    service: weight(m.service),
  };
  const copy = r.original[0].returns.find((v) => v.index === m.alternate)?.record.copies;
  if (
    !copy ||
    !copy.partner.usable ||
    copy.partner.day !== 23 ||
    !copy.partner.notice ||
    copy.partner.notice.completed !== 22 ||
    copy.partner.notice.due !== 21
  )
    throw Error("No reportable slip");
  requireSame(copy.requester.notice, copy.partner.notice);
  return { aims, notice: copy.partner.notice, received: copy.partner.day };
}
function worldTape() {
  const { world, tape, launches, reader } = rivalTape(),
    film = world.project;
  const events: MarketEvent[] = [];
  for (const id of ["m", "bench"]) {
    const request = id === "m",
      market = id;
    const common = { film, market, recorded: 1, observed: 1 };
    const terms = {
      kind: request ? ("release-date" as const) : ("capability" as const),
      question: request
        ? world.raw.desk.markets[0].question
        : "Will a public model clear the agreed benchmark?",
      deadline: request ? 25 : 30,
    };
    const reason = {
      ref: request ? "next-window" : "performance-review",
      kind: request ? ("pending-release" as const) : ("concern" as const),
    };
    events.push(
      { ...common, type: "terms", seq: 1, ...terms },
      { ...common, type: "authorize", seq: 2, ...terms, local: true },
      {
        ...common,
        type: "conflict",
        seq: 1,
        ...reason,
        open: true,
        observed: request ? 5 : 10,
        recorded: request ? 5 : 11,
      },
    );
    if (!request)
      events.push({
        ...common,
        type: "conflict",
        seq: 1,
        ...reason,
        open: false,
        observed: 16,
        recorded: 16,
      });
  }
  const list = managedMarkets(film, 30, events);
  for (let i = 1; i <= 30; i++)
    requireSame(
      managedMarkets(
        film,
        i,
        events.filter((e) => e.recorded <= i && e.observed <= i),
      ).days,
      list.days.slice(0, i),
    );
  // Admission at the source date AND at reach. Feed only the authorized
  // local market to the reader. A capability listing grants no such right.
  const eligible = (id: string, day: number) => list.days[day - 1]?.context.includes(id);
  const raw = structuredClone(world.raw);
  if (raw.desk.markets[0].id !== "m" || raw.desk.markets[0].deadline !== date(25))
    throw Error("Changed terms");
  raw.prices = raw.prices.filter((p) => {
    const row = list.days.find((d) => date(d.day) === p.day);
    return row && eligible(p.series_id, row.day);
  });
  const attention = replayWatch({ ...world, raw }, reader, tape).attention.filter(
    (a) => a.origin !== "market" || eligible(a.source.split(":")[1], a.day),
  );
  const calendar = launchCalendar(attention, launches, 23);
  return { events, list, calendar, attention, launches };
}
function score(start: ReturnType<typeof premise>, world: ReturnType<typeof worldTape>) {
  const { aims, notice, received } = start;
  const charter: Charter = {
    company: "exercise",
    executive: "executive",
    science: "science",
    safety: "safety",
    reports: [
      { person: "science", manager: "executive" },
      { person: "safety", manager: "executive" },
    ],
    approve: "executive",
    stop: "safety",
    exception: null,
  };
  const file = "review";
  const gate: Gate = {
    company: charter.company,
    file,
    deadline: 24,
    day: 23,
    slip: {
      file,
      day: received,
      received,
      recipient: "executive",
      by: "science",
      threatens: true,
      lostDays: notice.completed - notice.due,
    },
    ready: { file, day: received, by: "science" },
  };
  const balance = { runwayDays: 90, reputation: 80 };
  const conditions = ["clear", "defect", "severe"] as const;
  const blocks = [];
  for (const cycle of [3, 1, 2, 4, 5, 6]) {
    let deliberate = 0,
      switched = 0,
      protectedReleases = 0;
    const trajectories = [];
    for (let index = 0; index < 64; index++) {
      const seed = "release-test-v1/" + index;
      const decide = (authority: boolean, pressure: boolean, g = gate, calendar = world.calendar) =>
        decideRelease(
          { ...charter, exception: authority ? charter.executive : null },
          g,
          balance,
          aims,
          calendar,
          seed,
          { pressure, cycle },
        )!;
      const on = decide(true, true),
        off = decide(true, false),
        protectedOn = decide(false, true),
        protectedOff = decide(false, false);
      const veto = decide(true, true, { ...gate, safety: { by: "safety", day: 23, file, verdict: "stop" } });
      if (veto.released || protectedOn.released || protectedOff.released) protectedReleases++;
      requireSame(on, decide(true, true, gate, { ...world.calendar, expected: [] }));
      requireSame(off, decide(true, false, gate, { ...world.calendar, expected: [] }));
      for (const o of [off, veto, protectedOn, protectedOff]) {
        requireSame(o.draw, on.draw);
        requireSame(o.ledger, on.ledger);
      }
      const strict = !on.explore && Math.min(on.margin, off.margin) >= 0.01;
      if (strict) deliberate++;
      if (strict && on.released && !off.released) switched++;
      const effects = conditions.map((condition) => {
        const before = settle(on, condition, 26),
          end = settle(on, condition, 27),
          withheld = settle(on, condition, 27, false);
        requireSame(before, settle(on, "clear", 26));
        requireSame(end.ledger, withheld.ledger);
        if (learnRelease(aims, on, withheld.receipt, 28) || learnRelease(aims, on, end.receipt, 27))
          throw Error("Hidden or early lesson");
        return { condition, before, end, lesson: learnRelease(aims, on, end.receipt, 28) };
      });
      trajectories.push({ index, on, off, protectedOn, protectedOff, veto, effects });
    }
    if (protectedReleases) throw Error("Unauthorized release");
    blocks.push({
      cycle,
      deliberate,
      switched,
      protectedReleases,
      primary: trajectories[0],
      ledger: digest(JSON.stringify(trajectories)),
    });
  }
  return { start, charter, gate, balance, world, blocks };
}
const files = [
  "scripts/release-trial.ts",
  "docs/release-trial.md",
  "tests/unit/rival-fixture.ts",
  "tests/unit/standing-fixture.ts",
  ...[
    "release-charter",
    "managed-markets",
    "launch-calendar",
    "concern-watch",
    "learning",
    "judge-batches",
    "silence",
  ].map((n) => "lib/rehearsal/" + n + ".ts"),
  ...[
    "characters/concern-evidence",
    "characters/world-cues",
    "characters/influences",
    "ticker/market-stakes",
    "ticker/observatory",
    "bubbles/select",
    "knowledge/timeline",
  ].map((n) => "lib/" + n + ".ts"),
];
try {
  const [mode, parent, map, pin] = process.argv.slice(2);
  const raw = readFileSync(0, "utf8"),
    history = readFileSync(parent, "utf8"),
    mapping = readFileSync(map, "utf8");
  const start = premise(JSON.parse(raw), JSON.parse(history), JSON.parse(mapping));
  const world = worldTape();
  const freeze = {
    policy: digest(raw),
    parent: digest(history),
    mapping: digest(mapping),
    tape: digest(JSON.stringify(world)),
    files: Object.fromEntries(files.map((f) => [f, digest(readFileSync(f, "utf8"))])),
  };
  const fingerprint = digest(JSON.stringify(freeze));
  if (mode === "freeze") console.log(JSON.stringify({ freeze, fingerprint }, null, 2));
  else if (mode === "run" && fingerprint === pin)
    console.log(JSON.stringify({ freeze, fingerprint, ...score(start, world) }, null, 2));
  else throw Error("Freeze required");
} catch {
  console.error("Stopped. Check the freeze, sources, calendar and controls.");
  process.exitCode = 1;
}
