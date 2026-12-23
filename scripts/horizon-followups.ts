// Post-run diagnostic only. Read the verified v6 controls and count the
// prerequisites in pair-encounters.ts. Never create a scene or change a vote.
import { isDeepStrictEqual as same } from "node:util";
import { readFileSync } from "node:fs";
import expected from "../benchmarks/learning-emergence-v6.json";
import saved from "../benchmarks/learning-emergence-v6.control.json";
import { prepareHorizon } from "./horizon-registration";
import { scanHorizon } from "../lib/rehearsal/horizon-scan";
import { originalDays } from "../lib/rehearsal/horizon-world";

try {
  const { inputs, pin } = prepareHorizon(readFileSync(0, "utf8"));
  if (!same(pin, expected)) throw Error();
  const { runs, summary } = scanHorizon(inputs, pin);
  if (!same(summary, saved)) throw Error();

  const counts = (kind: "research" | "home") => {
    const total = { days: 0, active: 0, leadChanged: 0, crossing: 0, cue: 0, linkedBeat: 0, reachingOut: 0 };
    for (const { agenda, w } of runs) {
      // A lone early invitation cannot have a next-day reply pending on day 31.
      // Restrict this check to the observed single-opening agendas.
      const first = kind === "home" ? agenda.firstHome : agenda.firstResearch;
      const { frame, day } = w.openings.find(o => o.frame.kind === kind)!;
      if (day >= originalDays || first !== 1 || agenda.lateResearch || agenda.lateHome) throw Error();
      const { other, hub, concern } = frame;
      for (const lead of w.steps.filter(s => s.actor === other && s.day > originalDays)) {
        total.days++;
        const reply = w.steps.find(s => s.actor === hub && s.day === lead.day)!;
        if (!lead.goal || !reply.goal || lead.goal.concern !== concern || lead.goal.tactic === "pause") continue;
        total.active++;
        if (lead.changed) total.leadChanged++;
        if (lead.crossing || reply.crossing) total.crossing++;
        if (lead.cue?.concern === concern) total.cue++;
        if (lead.directorBeats?.some(b => b.links?.some(l => l.actor === other && l.concern === concern)))
          total.linkedBeat++;
        const next = reply.goal.readingMove;
        if (next?.partner === other && next.move !== "pause") total.reachingOut++;
      }
    }
    return total;
  };
  console.table({ research: counts("research"), home: counts("home") });
} catch {
  console.error("Expected the verified v6 controls and the original private opening. No diagnostics.");
  process.exitCode = 2;
}
