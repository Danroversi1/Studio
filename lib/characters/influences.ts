import type { Contract } from "../ticker/market-stakes";
import type { Point } from "../ticker/sources";
import { withinDeadline } from "../ticker/observatory";
import { move } from "./world-cues";
import type { Signal } from "./concern-evidence";
import { realDateOf } from "../knowledge/timeline";

export type Influence = {
  id: string;
  series_id: string;
  direction: "raise" | "lower";
  reason: string;
  day: number;
  question: string;
  deadline: string;
};
export type Scope = { project: string; character: string; day: number; root: string; previous: string };

export function validInfluence(link: Influence, m: Contract, through: string, day: number) {
  return (
    m.local &&
    !m.paused &&
    link.day <= day &&
    link.series_id === m.id &&
    link.question === m.question &&
    link.deadline === m.deadline &&
    withinDeadline(m.deadline, through)
  );
}
export function influenced(
  links: Influence[],
  markets: Contract[],
  prices: (Point & { series_id: string })[],
  through: string,
  day: number,
  direct: Signal[],
): Signal[] {
  return links.flatMap((link) => {
    const m = markets.find((m) => m.id === link.series_id);
    if (!m || !validInfluence(link, m, through, day)) return [];
    const key = "market:" + m.id + ":" + through;
    if (direct.some((s) => s.key === key)) return [];
    const change = move(
      prices.filter((p) => p.series_id === m.id),
      through,
    );
    if (!change) return [];
    const raise = link.direction === "raise" ? change.delta > 0 : change.delta < 0;
    return [
      {
        key,
        date: through,
        title: m.question,
        url: m.url,
        source: "Influence · " + m.adapter + " · Yes " + change.label,
        linkId: link.id,
        reason:
          link.reason +
          " · Suggested effect: " +
          (raise ? "raise" : "lower") +
          " intensity. The outcome remains uncertain.",
        suggested: raise ? ("reinforce" as const) : ("counter" as const),
      },
    ];
  });
}
export function historyWindow(through: string, today: string) {
  const end = through < today ? realDateOf(2, through) : today;
  return { start: realDateOf(-6, end), end };
}
