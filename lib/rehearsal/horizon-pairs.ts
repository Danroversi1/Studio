import { fingerprint } from "./emergence-opening";
import { playExploration as originalPlay } from "./exploration-play";
import { playExploration } from "./horizon-play";
import type { Scan } from "./horizon-scan";
import { scoreExploration } from "./horizon-score";
import { days, lateActions, verifyPrefix } from "./horizon-world";

// Keep the v5 paired result comparable, including its cell digest. Additional
// measurements describe time coverage only and never contribute to the score.
export function scoreHorizon(scan: Scan) {
  const { summary, runs } = scan;
  if (summary.days !== days || fingerprint(runs.map(r => [r.w.steps, r.w.openings, r.agenda])) !== summary.agendas)
    throw Error("Agenda drift");
  const result = scoreExploration(scan); // validates the gate and replays controls before learning
  const secondHalf = runs.map(({ v5, w }) => {
    const arm = playExploration(w, true);
    verifyPrefix(arm, originalPlay(v5.w, true));
    return lateActions(arm);
  });
  return { ...result, days, agendas: summary.agendas, secondHalf };
}
