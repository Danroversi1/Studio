import type { Actor, Seed } from "./types";
import { resolveCastNames } from "./cast-names";
import { namedCast } from "./intentions";

// The first v2 histories predate the name fix. Pin both versions at opening.
export type DailySeed = Seed & { routeVersion?: 2; castNamesVersion?: 2 };

export function dailyCast(seed: DailySeed, actors: Actor[]) {
  return seed.routeLearning === true && seed.routeVersion === 2 && seed.castNamesVersion === 2
    ? resolveCastNames(actors) : namedCast(actors);
}
