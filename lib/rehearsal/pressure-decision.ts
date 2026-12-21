// The old study is frozen. Start from the same unpressured choices and
// charter, price deferral once, then price the executive's perceived risk.
// No hidden condition, future loss, or other person's mood is an input.
import { launchPressure, type PressureInput, type PressureOptions } from "./launch-pressure";
import {
  decideRelease,
  authorizes,
  settle,
  type Condition,
  type Charter,
  type Gate,
  type Ledger,
  type Mandate,
} from "./release-charter";
import { probe, type Values } from "./learning";
import { alertness } from "./silence";
import type { Actor } from "./types";

export type RiskSettings = PressureOptions & {
  risk?: number;
  motivated?: boolean;
  serviceCost?: boolean;
  competitionPressure?: boolean;
};
export type ReleaseOpening = { charter: Charter; gate: Gate; balance: Ledger; aims: Mandate };
export type Executive = Pick<
  Actor,
  "id" | "restStress" | "restHappiness" | "threshold" | "stress" | "happiness"
>;
const round = (n: number) => Math.round(n * 1e9) / 1e9;
export function pressureDecision(
  open: ReleaseOpening,
  reader: Executive,
  world: PressureInput,
  seed: string,
  settings: RiskSettings = {},
) {
  const { charter: c, gate: g, balance, aims } = open;
  const risk = settings.risk ?? 0.5;
  if (
    reader.id !== c.executive ||
    !Number.isFinite(risk) ||
    risk < 0 ||
    risk > 1 ||
    ![reader.threshold, reader.restStress, reader.stress, reader.happiness, reader.restHappiness].every(
      (n) => Number.isFinite(n) && Math.abs(n) <= 100,
    ) ||
    reader.threshold <= reader.restStress ||
    world.confirmed.some((item) => item.day > g.day)
  )
    throw Error("Wrong executive opening");
  const signal = launchPressure(world, settings);
  const confirmed = world.confirmed.filter((x) =>
    signal.contributions.some((v) => v.kind === "confirmed" && v.event === x.event && v.date === x.date),
  );
  const unique = Array.from(new Map(confirmed.map((x) => [x.event, x])).values());
  const base = decideRelease(
    c,
    g,
    balance,
    aims,
    { confirmed: unique, expected: [], gap: unique.length },
    seed,
    { cycle: 1, pressure: false },
  );
  if (!base) return;
  const urgency = settings.competitionPressure === false ? 0 : signal.pressure;
  const strain = alertness(reader, reader.stress, reader.happiness);
  // Dramatic assumption. Either source of motivated reasoning can remove
  // up to 35% of the initial concern. They cannot erase it altogether.
  const perceived = round(risk * (settings.motivated === false ? 1 : 1 - 0.35 * strain - 0.35 * urgency));
  const penalty = settings.serviceCost === false ? 0 : round((aims.service * perceived) / 400);
  const delay = round((aims.competition * urgency) / 400);
  const scores: Values = {
    verify: round(base.scores.verify! - 2 * delay),
    confront: round(base.scores.confront! - delay),
    ...(base.feasibility ? { escalate: round(base.scores.escalate! - penalty) } : {}),
  };
  const pick = probe(
    { actor: c.executive, day: g.day, id: g.file, situation: "release-window" },
    seed,
    scores,
    [],
  );
  const action = pick.on;
  if (pick.draw !== base.draw || (action !== "verify" && action !== "confront" && action !== "escalate"))
    throw Error("Unmatched choice");
  const decision = ({ verify: "back-delay", confront: "demand-fix", escalate: "exception" } as const)[action];
  const ranked = Object.values(scores).sort((a, b) => b - a);
  return {
    ...base,
    signal,
    urgency,
    delay,
    scores,
    action,
    decision,
    margin: round(ranked[0] - ranked[1]),
    due: action === "confront" ? g.day + 1 : null,
    revisit: action === "verify" ? g.day + 2 : null,
    released: action === "escalate" && authorizes(c, g, c.executive, "exception"),
    perspective: {
      stress: reader.stress,
      happiness: reader.happiness,
      strain,
      risk,
      perceived,
      service: aims.service,
      penalty,
    },
  };
}
export function settlePressure(
  order: NonNullable<ReturnType<typeof pressureDecision>>,
  condition: Condition,
  through: number,
  copy = true,
) {
  const close = settle(order, condition, through, copy);
  // A release begins a new competitive window. No subtraction of an
  // arbitrary single product from a lifetime count.
  return { ...close, ledger: { ...close.ledger, gap: order.released ? 0 : close.ledger.gap } };
}
