import type { Seed } from "./types";

// Historical seeds have no version. The v2 rule is pinned once per generation.
export type DailySeed = Seed & { routeVersion?: 2;
  // Needs route learning version 2, which stages the evenings. Nothing sets this in production yet.
  trustRules?: true };
