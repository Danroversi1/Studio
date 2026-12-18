import { currentLink, type Contract, type Stake, type LinkRow } from "./market-stakes";
import { sharedThrough } from "../characters/world-cues";
import { realDateOf } from "../knowledge/timeline";
import { isTracked } from "../sim/rules";
import type { CastRole } from "../characters/roles";
import type { Point } from "./sources";

type Input = { weight: number; relation: "yes" | "no" };
// Keep the two axes independent. Multiple descriptions of one outcome must
// never multiply its impact, even when the character has mixed feelings.
export function reaction(delta: number, inputs: Input[]) {
  if (!Number.isFinite(delta) || Math.abs(delta) > 100) throw Error("Invalid move");
  let stress = 0,
    happiness = 0;
  for (const { weight, relation } of inputs) {
    if (!Number.isFinite(weight) || Math.abs(weight) > 100) throw Error("Invalid stake");
    const value = (delta * (relation === "no" ? -1 : 1) * weight) / 100;
    stress = Math.max(stress, -value);
    happiness = Math.max(happiness, value);
  }
  const points = (v: number) => Math.min(10, Math.round(v / 5));
  return { stress: points(stress), happiness: points(happiness) };
}

export function groupsFor(
  desk: { markets: Contract[]; stakes: Stake[]; links: LinkRow[]; day: number },
  roles: Map<string, CastRole | null>,
  anchor: string,
) {
  const groups = new Map<
    string,
    {
      market: Contract;
      character: string;
      name: string;
      through: string;
      inputs: (Input & { body: string })[];
    }
  >();
  for (const link of desk.links) {
    const m = desk.markets.find((x) => x.id === link.series_id);
    const stake = desk.stakes.find((x) => x.id === link.stake_id);
    if (
      !m?.local ||
      !stake ||
      !currentLink(link, m, stake, desk.day) ||
      !(link.relation === "yes" || link.relation === "no")
    )
      continue;
    const role = roles.get(stake.character_id) ?? null;
    if (!isTracked(role)) continue;
    const key = m.id + ":" + stake.character_id;
    const group = groups.get(key) ?? {
      market: m,
      character: stake.character_id,
      name: stake.name,
      through: sharedThrough(anchor, desk.day, role, role),
      inputs: [] as (Input & { body: string })[],
    };
    group.inputs.push({ weight: stake.weight, relation: link.relation, body: stake.body });
    groups.set(key, group);
  }
  return [...groups.values()];
}

export function reading(points: Point[], through: string, inputs: Input[]) {
  const before = points.find((p) => p.day === realDateOf(0, through))?.value;
  const after = points.find((p) => p.day === through)?.value;
  if (
    before == null ||
    after == null ||
    ![before, after].every((n) => Number.isFinite(n) && n >= 0 && n <= 100)
  )
    return null;
  const delta = Math.round((after - before) * 10) / 10;
  return { before, after, delta, ...reaction(delta, inputs) };
}
