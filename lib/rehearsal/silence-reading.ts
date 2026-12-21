import { alertness } from "./silence";
import type { SelfModel } from "./self-model";

// A private expectation, never a finding about the other person. Keep
// numbers and the possibility of a later choice outside the judge's input.
export const impressions = {
  open: { cost: 0, text: "I can’t draw a conclusion yet." },
  allow_time: { cost: 1, text: "I can give them more time." },
  uneasy: { cost: 2, text: "I’m starting to doubt I’ll get an answer." },
  overlooked: { cost: 4, text: "I worry my request has been overlooked." },
};
export type Impression = keyof typeof impressions;
export type WaitReading = { impression: Impression; day: number; source: "local" | "judge" };
export type JudgedWait = { receipt: string; context: string; impression: Impression };

export function asImpression(raw: unknown): Impression {
  if (typeof raw !== "string" || !Object.hasOwn(impressions, raw)) throw Error("Invalid silence impression");
  return raw as Impression;
}

// Without a recorded judgment, use the existing alert bands, measured
// BEFORE the alert added strain. This is a labelled local estimate only.
export function estimateWait(self: SelfModel): Impression {
  if (!self.silence || !self.correspondent) return "open";
  const level = alertness(
    { ...self, threshold: self.breakingPoint },
    self.silence.before,
    self.currentHappiness,
  );
  return level >= 0.75 ? "overlooked" : level >= 0.4 ? "uneasy" : "allow_time";
}
