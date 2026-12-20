import { createHash } from "node:crypto";
import { attributionRequest, type Opening } from "./attribution";
import {
  compareLearning,
  creditOptions,
  feasible,
  movement,
  preferred,
  type Action,
  type Choice,
} from "./learning";

// This is a private, offline check on a supplied schedule. Never synthesize
// personal preferences or turn unobserved reports into learning opportunities.
export type Plan = { firstDay: number; actors: string[]; opening: Opening };

// A plausible misreading of something seen has the same learning effect as
// an accurate reading at the same confidence. Truth belongs to evaluation.
// Keep the old full gain/setback as a separate stress test.
const scenarios = [
  { scenario: "timing", basis: "timing", confidence: 0.25, magnitude: 0.5 },
  { scenario: "typical", basis: "observed", confidence: 0.5, magnitude: 0.5 },
  { scenario: "observedStrong", basis: "observed", confidence: 0.8, magnitude: 0.5 },
  { scenario: "strong", basis: "observed", confidence: 0.8, magnitude: 1 },
] as const;

function threshold(c: Choice, action: Action, reward: number, confidence: number) {
  let value = c.before[action]!;
  const leader = preferred(c.before, c.tieOrder);
  // One distinct outcome per day, holding the other action values fixed.
  // Rounding in movement makes this monotonic recurrence reach a fixed point.
  for (let n = 1; ; n++) {
    const next = movement(value, reward, confidence, 0);
    if (value === next) return null;
    const current = { ...c.before, [action]: next };
    if (preferred(current, c.tieOrder) !== leader) return n;
    value = next;
  }
}

export function sensitivity({ firstDay, actors, opening }: Plan) {
  if (
    !Number.isSafeInteger(firstDay) ||
    firstDay < 1 ||
    !Number.isSafeInteger(firstDay + 29) ||
    !Array.isArray(actors) ||
    !actors.length ||
    new Set(actors).size !== actors.length ||
    !opening ||
    !Array.isArray(opening.observations) ||
    !Array.isArray(opening.witnesses) ||
    !Array.isArray(opening.policies) ||
    !Array.isArray(opening.probes) ||
    !Array.isArray(opening.decisions)
  )
    throw Error("Missing frozen inputs");
  const { probes, policies, decisions, observations, witnesses } = opening;
  const { choices } = compareLearning({ ...opening, attributions: [] });
  if (
    actors.some((actor) => !probes.some((p) => p.actor === actor)) ||
    policies.some(
      (p) =>
        actors.includes(p.actor) && !probes.some((c) => c.actor === p.actor && c.situation === p.situation),
    ) ||
    [...probes, ...decisions].some((p) => p.day < firstDay || p.day >= firstDay + 30) ||
    observations.some((o) => o.day >= firstDay + 30)
  )
    throw Error("Missing probe or invalid 30-day schedule");

  const seen = new Map(observations.map((o) => [o.id, o]));
  for (const d of decisions) {
    if (!actors.includes(d.actor) || !witnesses.some((w) => w.actor === d.actor && w.decision === d.id))
      continue;
    const policy = policies.find((p) => p.actor === d.actor && p.situation === d.situation);
    if (!policy || feasible(d, policy.prior, seen)[d.action] === undefined)
      throw Error("Missing feasible action prior");
  }
  const receipts = observations.map((o) => {
    // Validate the same dated aims, witnesses, facts and recipients as capture.
    const request = attributionRequest(opening, o.id);
    return { o, candidates: request ? creditOptions(o, opening) : [] };
  });
  const rows = choices
    .filter((c) => actors.includes(c.actor))
    .flatMap((c) => {
      const policy = policies.find((p) => p.actor === c.actor && p.situation === c.situation);
      if (!policy || !Object.keys(policy.prior).length) throw Error("Missing frozen policy");
      const leader = preferred(c.before, c.tieOrder);
      return (Object.keys(c.before) as Action[]).flatMap((action) => {
        const opportunities = receipts.flatMap(({ o, candidates }) => {
          if (o.actor !== c.actor || o.day >= c.day || o.day < firstDay) return [];
          const d = candidates.find((d) => d.situation === c.situation && d.action === action);
          return d ? [{ o, d }] : [];
        });
        const distinct = new Set(opportunities.map(({ o }) => o.outcome)).size;
        return scenarios.map(({ scenario, basis, confidence, magnitude }) => {
          const reward = action === leader ? -magnitude : magnitude;
          // Let the real scorer handle ordering, retries, daily caps and the
          // shared draw. These favorable hypothetical effects never enter a tape.
          const {
            choices: [after],
          } = compareLearning({
            ...opening,
            probes: [c],
            attributions: opportunities.map(({ o, d }) => ({
              decision: d.id,
              observation: o.id,
              basis,
              confidence,
              cause: "Sensitivity check",
              progress: d.aims.map((a) => ({ aim: a.id, value: reward })),
            })),
          });
          return {
            actor: c.actor,
            situation: c.situation,
            probe: c.id,
            day: c.day,
            leader,
            action,
            prior: c.before[action]!,
            scenario,
            basis,
            reward,
            confidence,
            needed: threshold(c, action, reward, confidence),
            distinct,
            exploring: c.explore,
            off: c.off,
            on: after.on,
            flips: after.on !== c.off,
          };
        });
      });
    });
  return { openingHash: createHash("sha256").update(JSON.stringify(opening)).digest("hex"), rows };
}

// One line per feasible action. Probe IDs are unique across the frozen opening.
export function sensitivityTable(rows: ReturnType<typeof sensitivity>["rows"]) {
  const lines = new Map<string, Record<string, string | number | boolean>>();
  const columns = {
    timing: "Timing .25",
    typical: "Observed .50",
    observedStrong: "Observed .80",
    strong: "Full ±1 .80",
  };
  for (const {
    actor,
    situation,
    probe,
    day,
    leader,
    action,
    prior,
    distinct,
    exploring,
    off,
    scenario,
    needed,
    on,
  } of rows) {
    const key = JSON.stringify([probe, action]);
    const line = lines.get(key) ?? {
      actor,
      situation,
      probe,
      day,
      leader,
      action,
      prior,
      distinct,
      exploring,
      off,
    };
    line[columns[scenario]] = `${needed ?? "never"} / ${on}`;
    lines.set(key, line);
  }
  return [...lines.values()];
}
