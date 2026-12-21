// Private files on stdin/stdout only. Freeze reads dated history and measures
// capacity. It cannot invoke the new simulated consequence or inspect its draws.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { enact } from "../lib/rehearsal/aftermath";
import { reviewedExchange, type ExchangeInput } from "../lib/rehearsal/exchange-trial";
import { practiceOpening, practice, capacity, regimes } from "../lib/rehearsal/report-practice";
import { sweep } from "../lib/rehearsal/trial-ten";

type Prior = {
  archive: { parent: ExchangeInput; setup: { contacts: { person: number; trust: number }[] } };
  opening: { transfer: { writer: number; checker: number; report: number; day: number } };
};
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
const load = (p: string) => readFileSync(p, "utf8");

function freeze(input: string) {
  const { archive, opening }: Prior = JSON.parse(input);
  const { seed, actor, day, experience } = reviewedExchange(archive.parent);
  const policies = experience.policies.filter(
    (p) => p.actor === actor && p.situation === experience.situation,
  );
  const [first, second] = [...archive.setup.contacts].sort((a, b) => b.trust - a.trust);
  if (seed.day !== 1 || policies.length !== 1 || !first || first.trust < 50 || first.trust === second?.trust)
    throw Error("No unique opening");
  const original = enact(seed).path;
  const main = practiceOpening(
    seed,
    original,
    { requester: actor, partner: seed.actors[first.person].id, report: experience.subject, day },
    { report: experience.subject, day: archive.parent.plan.firstDay, policy: policies[0] },
  );
  const other = structuredClone(seed);
  const t = opening.transfer;
  const sender = other.actors[t.checker],
    peer = other.actors[t.writer];
  const source = other.exposures[t.report],
    cue = source.cues[0];
  const check = { requester: sender.id, partner: peer.id, day: t.day + 1, report: cue.id };
  if (
    !main ||
    new Set([actor, main.partner.actor, sender.id, peer.id]).size !== 4 ||
    source.actor !== peer.id ||
    source.day !== t.day ||
    source.cues.length !== 1 ||
    cue.type !== "Report" ||
    cue.id === main.report ||
    sender.concerns.length !== 1 ||
    other.exposures.some((e) => e.actor === sender.id && e.cues.some((c) => c.id === cue.id)) ||
    practiceOpening(seed, original, check)
  )
    throw Error("Changed holdout");
  const dest = other.exposures.filter((e) => e.actor === sender.id && e.day === check.day);
  if (dest.length !== 1 || dest[0].cues.length) throw Error("Occupied slot");
  const { id, subject, date, title } = cue;
  dest[0].cues.push({
    type: "Report",
    id,
    subject,
    date,
    title,
    concern: sender.concerns[0].id,
    reason: "Hypothetical authorized copy of the headline only.",
    effect: "uncertain",
    stress: 0,
    happiness: 0,
  });
  const copy = enact(other).path;
  const past = (p: typeof original) =>
    JSON.stringify([p.steps, p.scenes].map((xs) => xs.filter((s) => s.day < check.day)));
  if (past(original) !== past(copy)) throw Error("Copy changed earlier days");
  const transfer = practiceOpening(other, copy, check);
  const files = [
    "docs/trial-ten.md",
    "scripts/report-practice-trial.ts",
    ...[
      "report-encounter",
      "report-practice",
      "trial-ten",
      "cast-transfer",
      "learning",
      "aftermath",
      "contacts",
      "engine",
    ].map((f) => "lib/rehearsal/" + f + ".ts"),
  ];
  return {
    parent: digest(input),
    sources: Object.fromEntries(files.map((f) => [f, digest(load(f))])),
    recorded: { originalEncounter: true, transferEncounter: false, repeatRecords: 0 },
    cases: [main, transfer].map((o, i) => ({
      copy: i === 1,
      opening: o ?? null,
      capacity: o ? capacity(o) : [],
    })),
  };
}

try {
  const input = readFileSync(0, "utf8"),
    manifest = freeze(input);
  const [mode, pin] = process.argv.slice(2);
  const fingerprint = digest(JSON.stringify(manifest));
  if (mode === "freeze") console.log(JSON.stringify({ fingerprint, manifest }, null, 2));
  else if (mode === "run" && pin === fingerprint) {
    const cases = manifest.cases.map(({ opening: o, copy }) => {
      if (!o) return { copy, available: false, passed: false };
      const quiet = practice(o, 0, "neutral", { archiveOnly: true });
      if (
        quiet.slips.length ||
        quiet.credits.length ||
        quiet.acts.length > 2 ||
        JSON.stringify(quiet) !== JSON.stringify(practice(o, 0, "neutral", { archiveOnly: true, off: true }))
      )
        throw Error("Quiet control changed");
      const results = regimes.map((regime) => sweep(o, regime));
      return { copy, available: true, quiet, results, passed: results[0].qualifying > 0 };
    });
    console.log(JSON.stringify({ fingerprint, cases, passed: cases.every((c) => c.passed) }, null, 2));
  } else throw Error("Freeze before replay");
} catch {
  console.error(
    "Trial stopped. Verify the prior archive, dated encounters, freeze fingerprint and matched controls.",
  );
  process.exitCode = 1;
}
