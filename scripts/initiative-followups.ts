// Descriptive check after scoring. Only role-level counts are public. The
// registered scan and score do not import this script or use its output.
import { readFileSync } from "node:fs";
import { isDeepStrictEqual as same } from "node:util";
import expected from "../benchmarks/learning-emergence-v7.json";
import controls from "../benchmarks/learning-emergence-v7.control.json";
import paired from "../benchmarks/learning-emergence-v7.paired.json";
import { prepareInitiative } from "./initiative-registration";
import { scanInitiative } from "../lib/rehearsal/initiative-scan";
import { scoreInitiative } from "../lib/rehearsal/initiative-score";
import { meetings } from "../lib/rehearsal/initiative-log";
import { playInitiative } from "../lib/rehearsal/initiative-play";

try {
  const { inputs, pin } = prepareInitiative(readFileSync(0, "utf8"));
  if (!same(pin, expected)) throw Error();
  const scan = scanInitiative(inputs, pin);
  if (!same(scan.summary, controls) || !same(scoreInitiative(scan), paired)) throw Error();
  const rows = scan.runs.flatMap(({ w, off }, i) => {
    const on = playInitiative(w, true);
    if (!same(on.acts, off.acts)) throw Error();
    return w.openings.map(({ frame, day }) => {
      const { kind, hub } = frame;
      const days = on.decisions.filter(d => d.owner.kind === kind && d.owner.actor === hub);
      const named = days.filter(d => w.steps.find(s => s.actor === hub && s.day === d.day)
        ?.goal?.partners.includes(d.owner.partner));
      const calls = meetings(on).filter(c => c.act.kind === kind);
      const acts = on.acts.filter(a => a.kind === kind);
      const credits = on.updates.filter(u => u.source.kind === kind && u.delta);
      return {
        calendar: i + 1, pair: kind, hubDays: days.length, hubNamedPartner: named.length,
        nextDayMeetings: calls.filter(c => c.act.day === day + 1).length,
        hubStarts: calls.filter(c => c.act.actor === hub).length,
        visitorAsks: acts.filter(a => a.actor === frame.other && a.move === "ask").length,
        visitorOffers: acts.filter(a => a.actor === frame.other && a.move === "offer").length,
        hubPlans: acts.filter(a => a.actor === hub && a.move === "plan").length,
        hubTests: acts.filter(a => a.actor === hub && a.move === "test").length,
        testNamed: credits.filter(u => u.outcome === "test-named" && u.delta > 0).length,
        renewed: credits.filter(u => u.outcome === "renewed" && u.delta < 0).length,
      };
    });
  });
  console.table(rows);
} catch {
  console.error("Expected the registered v7 opening, controls and paired results. No diagnostics.");
  process.exitCode = 2;
}
