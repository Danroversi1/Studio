// Local private input and stdout only. No app, database or provider.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { sampleSize, type Practice } from "../lib/rehearsal/report-practice";
import { situationAt } from "../lib/rehearsal/situation-reversal";
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const sources = [
  "docs/trial-twelve.md",
  "scripts/situation-trial.ts",
  ...["situation-memory", "situation-reversal", "report-practice", "trial-ten", "learning"].map(
    (n) => "lib/rehearsal/" + n + ".ts",
  ),
];
type Parent = {
  frozen: {
    manifest: { sources: Record<string, string>; cases: { opening: Practice; copy: boolean }[] };
    fingerprint: string;
  };
};
function cases(data: string) {
  const { manifest, fingerprint } = (JSON.parse(data) as Parent).frozen;
  if (
    hash(JSON.stringify(manifest)) !== fingerprint ||
    manifest.cases.length !== 2 ||
    sources.slice(-3).some((f) => hash(readFileSync(f, "utf8")) !== manifest.sources[f])
  )
    throw Error("Changed opening or rules");
  return manifest.cases.map(({ opening, copy }, i) => {
    if (
      copy !== (i === 1) ||
      opening.end !== 30 ||
      !opening.report ||
      opening.start > 26 ||
      [opening.requester, opening.partner].some((p) => !p.actor || !p.concern || p.through < opening.start)
    )
      throw Error("Invalid opening");
    return { copy, fictionalRecurrence: true, ...study(opening) };
  });
}
type Row = ReturnType<typeof situationAt>;
function study(opening: Practice) {
  const rows: (Row & { score: NonNullable<Row["score"]> })[] = [];
  const ledgers: string[] = [];
  const memoryShifts: { index: number; role: string; from: string; to: string; margin: number }[] = [];

  const changes: Record<string, number> = {},
    lateChanges: Record<string, number> = {};
  let primary: Row | undefined,
    exchanges = 0,
    afterClose = 0,
    anyChange = 0;
  for (let block = 1; block <= 4; block++) {
    const digest = createHash("sha256");
    const world = { ...opening, report: JSON.stringify(["situation-calendar-v1", block, opening.report]) };
    for (let i = 0; i < sampleSize; i++) {
      const r = situationAt(world, i);
      r.index += (block - 1) * sampleSize;
      if (!r.index) primary = r;
      if (r.memoryChange === "requester" || r.memoryChange === "partner") {
        const j = r.memoryChange === "requester" ? 0 : 1;
        memoryShifts.push({
          index: r.index,
          role: r.memoryChange,
          from: r.reset[j]!.action,
          to: r.intake[j]!.action,
          margin: Math.min(r.reset[j]!.margin, r.intake[j]!.margin),
        });
      }
      if (r.score) rows.push({ ...r, score: r.score });
      if (r.intake.length === 2) exchanges++;
      if (r.receiptAfterClose) afterClose++;
      if (r.changed) anyChange++;
      changes[r.memoryChange] = (changes[r.memoryChange] ?? 0) + 1;
      lateChanges[r.lateChange] = (lateChanges[r.lateChange] ?? 0) + 1;
      digest.update(JSON.stringify(r) + "\n");
    }
    ledgers.push(digest.digest("hex"));
  }
  const count = (items: typeof rows) => ({
    paths: items.length,
    calendars: new Set(items.map((r) => Math.floor(r.index / 64))).size,
    streams: new Set(items.map((r) => r.index % 64)).size,
  });
  const summary = (mode: "carry" | "absent" | "cleared" | "onTime") => {
    const reasons: Record<string, number> = {};
    for (const r of rows) {
      const key = r.score[mode].reason;
      reasons[key] = (reasons[key] ?? 0) + 1;
    }
    const clean = rows.filter((r) => {
      const v = r.score[mode];
      return v.weakened && !v.early && v.next && !v.next.explore;
    });
    return {
      reasons,
      eligible: count(clean),
      newIssueEligible: count(clean.filter((r) => r.score[mode].scope === "new")),
      reversed: count(rows.filter((r) => r.score[mode].reason === "reversed")),
    };
  };
  const passed = rows.filter((r) => r.score.transfer);
  return {
    total: 4 * sampleSize,
    primary,
    anyChange,
    exchanges,
    afterClose,
    changes,
    lateChanges,
    memoryShifts,
    strict: count(rows),
    narrow: rows.filter((r) => r.score.carry.choice.margin < 0.01).length,
    weakened: rows.filter((r) => r.score.carry.weakened).length,
    carry: summary("carry"),
    absent: summary("absent"),
    reset: summary("cleared"),
    timely: summary("onTime"),
    transfer: count(passed),
    fragile: passed.filter((r) => r.score.carry.fragile).length,
    ledgers,
    rows,
  };
}
try {
  const data = readFileSync(0, "utf8");
  const freeze = {
    parent: hash(data),
    sources: Object.fromEntries(sources.map((f) => [f, hash(readFileSync(f, "utf8"))])),
  };
  const fingerprint = hash(JSON.stringify(freeze));
  const [mode, pin] = process.argv.slice(2);
  if (mode === "freeze") console.log(JSON.stringify({ freeze, fingerprint }, null, 2));
  else if (mode === "run" && pin === fingerprint) {
    const cohorts = cases(data);
    console.log(
      JSON.stringify(
        { freeze, fingerprint, cases: cohorts, transfer: cohorts.every((c) => c.transfer.paths > 0) },
        null,
        2,
      ),
    );
  } else throw Error("Fingerprint required");
} catch {
  console.error("Stopped. Check the opening, freeze and matched controls.");
  process.exitCode = 1;
}
