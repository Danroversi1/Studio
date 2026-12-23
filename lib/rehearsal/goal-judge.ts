// Authored, versioned judgments for the offline experiment. These are not
// provider outputs. No character, calendar, random draw or future outcome
// selects a rating. Unknown evidence never becomes a generic penalty.
import type { Dispatch, Step } from "./types";

export type Family = Dispatch["kind"] | NonNullable<Step["answer"]>["kind"] | "retest" | "probe" | "plan";
export type Signal = "consistent" | "different" | "declined" | "inconclusive" | "ask" | "silence" |
  "discovery" | "checked" | "deferred" | "time-offered" | "test-offered";
export type Aim = "independent" | "advice" | "date" | "method" | "unmapped";
export type Judgment = { progress: number; confidence: number; reason: string };

export const version = "recorded-goals-v1";
const abstain = (reason: string): Judgment => ({ progress: 0, confidence: 0, reason });
const record = (progress: number, confidence: number, reason: string): Judgment => ({ progress, confidence, reason });

// Bind each fictional settlement condition explicitly. Do not treat arbitrary
// free text, character names or a new promise as a known objective.
const tests = new Map<string,Aim>([
  ["An independent check settles the issue.", "independent"],
  ["An independent review reproduces the result.", "independent"],
  ["The editor has a second opinion.", "advice"],
  ["Get advice on the public methods section.", "advice"],
  ["Agree on a date.", "date"],
  ["Find a test that could disprove it.", "method"],
]);
export const objective = (test: string): Aim => tests.get(test) ?? "unmapped";

const exchange = {
  ask: record(0.5, 0.8, "A second example was requested. The question is being examined."),
  silence: record(-0.5, 0.25, "The wait has cost time. The reason for the silence is unknown."),
  discovery: record(-0.5, 0.25, "A separate copy reached me while I sat on this one. I may have lost time."),
  checked: record(0.5, 0.5, "I used time to check the conditions. Independent confirmation is still open."),
};

// The key includes the performed action as well as the observed consequence.
// An offer is progress toward a date. It cannot prove a promise was kept.
export function judge(aim: Aim, act: Family, signal: Signal): Judgment {
  if (act === "probe" && aim === "method" && signal === "test-offered")
    return record(1, 0.8, "My peer named a test I can try.");
  if (act === "plan" && aim === "date" && signal === "time-offered")
    return record(0.5, 0.8, "I have a concrete time to consider.");
  if ((act === "probe" && aim === "method" || act === "plan" && aim === "date") && signal === "deferred")
    return record(-0.5, 0.5, "My question was put off. Repeating the same request may cost more time.");
  if (aim !== "independent" && aim !== "advice") return abstain("No recorded rating for this aim.");
  if (act === "retest") {
    if (signal === "declined") return abstain("No slot was available. This says nothing about my method.");
    if (signal === "inconclusive") return abstain("One run left the comparison open.");
    if (aim === "independent" && (signal === "consistent" || signal === "different"))
      return record(0.5, 0.8, "A usable pair advances my check. One example cannot settle it.");
  }
  if ((act === "share" || act === "challenge") && (signal === "ask" || signal === "silence"))
    return exchange[signal];
  if (act === "ask" && signal === "silence") return exchange.silence;
  if ((act === "audit" || act === "hold") && signal === "checked")
    return aim === "independent" ? exchange.checked : abstain("My own check cannot give me somebody else's advice.");
  if ((act === "wait" || act === "withhold" || act === "continue") && signal === "discovery")
    return exchange.discovery;
  return abstain("No recorded interpretation for that act and observation.");
}

const round = (n: number) => Math.round(n * 1e9) / 1e9;

// A linked undertaking raises the weight of the same concern by half its
// remaining headroom. Its private wording never selects a credit direction.
export function movementForGoal(intensity: number, committed: boolean, rating: Judgment, spent: number) {
  if (![rating.progress, rating.confidence, intensity, spent].every(Number.isFinite) ||
      Math.abs(rating.progress) > 1 || rating.confidence < 0 || rating.confidence > 1 ||
      intensity < 0 || intensity > 100 || spent < 0 || spent > 0.4) throw Error("Invalid goal adjustment");
  const weight = (intensity + (committed && intensity ? (100 - intensity) / 2 : 0)) / 100;
  const raw = rating.progress * rating.confidence * weight * 0.5;
  const delta = Math.sign(raw) * Math.min(Math.abs(raw), 0.25, Math.max(0, 0.4 - spent));
  return { weight, delta: round(delta) || 0 };
}
