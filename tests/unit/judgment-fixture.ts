// Fictional evidence alternatives for a single pending signature.
import type { RiskReceipt } from "../../lib/rehearsal/known-risk";
import type { ConcernSignal, Focus } from "../../lib/rehearsal/evidence-decision";
import type { Executive, ReleaseOpening } from "../../lib/rehearsal/pressure-decision";
import type { PressureInput } from "../../lib/rehearsal/launch-pressure";
import type { Discovery } from "../../lib/rehearsal/market-discovery";
import type { MarketReader } from "../../lib/rehearsal/rival-reading";
export type Setup = {
  open: ReleaseOpening;
  reader: Executive;
  world: PressureInput;
  fixture: { input: Discovery; viewer: MarketReader; attention: { day: number; origin: string }[] };
};
export const variants = ["pending", "warning", "reassurance", "corroborated", "prior-incident"] as const;
export type Variant = (typeof variants)[number];
export function bookFor(p: Setup, variant: Variant, focus: Focus | "neutral" = "competition") {
  const { gate: g, charter: c } = p.open;
  const { viewer } = p.fixture;
  const film = viewer.film;
  const common = { actor: p.reader.id, company: g.company, film };
  const window = viewer.actor.concerns.find((x) => x.id === "release-window")!;
  const concerns: ConcernSignal[] =
    focus === "neutral"
      ? []
      : [
          {
            ...common,
            day: g.day - 1,
            source: focus === "competition" ? window.id : "safety-focus",
            focus,
            intensity: Math.max(0, window.intensity - (g.day - 2) * window.fade),
          },
        ];
  const report: RiskReceipt = {
    ...common,
    file: g.file,
    version: 1,
    issued: g.day - 2,
    received: g.day - 1,
    by: c.safety,
    source: "file-note",
    kind: "report",
    signal: variant === "reassurance" ? "reassurance" : "warning",
  };
  const receipts: RiskReceipt[] = variant === "pending" ? [] : [report];
  if (variant === "corroborated" || variant === "prior-incident")
    receipts.push({ ...report, kind: "finding", by: "independent-reviewer", source: "independent-test" });
  if (variant === "prior-incident")
    receipts.push({ ...report, kind: "incident", by: "operations", source: "past-case" });
  return { film, concerns, receipts };
}
