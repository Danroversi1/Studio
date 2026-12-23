// An offline prior over the same verbs as nightly readings. No free text,
// stranger's state, generated interpretation or receipt from another pair.
import { allowedMoves } from "../characters/reasoning-pairs";
import type { ProposedMove } from "../characters/reasoning-types";
import type { FrameKind, FrameSide } from "./frames";
import type { Aim, Judgment } from "./goal-judge";

export type Move = Exclude<ProposedMove, "decide">;
export type Role = "initiator" | "responder";
export type Signal = Move | "silence";
export type Options = { kind: FrameKind; role: Role; side: FrameSide; strained: boolean;
  incoming?: Move; distracted: boolean; final: boolean };

function tendencies(o: Options): [Move, Move] {
  const { side, incoming, strained, role, kind } = o;
  const concrete = kind === "research" ? "test" : "plan";
  if (role === "initiator") {
    if (incoming === "pause" && side.outlook === "strained")
      return kind === "home" ? ["pursue", "ask"] : ["challenge", "ask"];
    if (!o.final && incoming && incoming !== "pause" && (strained || side.outlook === "strained"))
      return ["pause", "ask"];
    if (incoming === concrete && side.outlook === "open") return [concrete, "ask"];
    if (incoming === "pause") return ["ask", concrete];
  }
  switch (side.behavior) {
    case "share": return side.knowledge === "knows" && !strained && side.outlook !== "strained"
      ? ["offer", "test"] : ["ask", "test"];
    case "challenge": return ["challenge", "test"];
    case "explain": return ["offer", "test"];
    case "recheck":
      if (incoming === "challenge" && !strained) return ["ask", "test"];
      return strained || side.outlook === "strained" ||
      ["conceals", "suspects", "misbeliefs"].includes(side.knowledge)
      ? ["pause", "test"] : ["test", "ask"];
    case "defer":
      if (strained || o.distracted) return ["pause", "plan"];
      return incoming === "offer" ? ["ask", "plan"] : ["plan", "offer"];
    case "protect": return ["plan", "offer"];
    case "pursue": return side.knowledge === "knows" ? ["pursue", "ask"] : ["ask", "plan"];
    case "ask": return ["ask", "plan"];
  }
}

// One neutral count each, two extra for the habitual response and one for
// the fallback. These are experimental weights, not stored probabilities.
export function priors(options: Options) {
  const verbs = allowedMoves(options.kind === "research" ? "peer" : "shared")
    .filter((m): m is Move => m !== "decide");
  const [first, second] = tendencies(options);
  if (first === second || !verbs.includes(first) || !verbs.includes(second)) throw Error("Invalid standing");
  return verbs.map(move => ({ move,
    score: (move === first ? 3 : move === second ? 2 : 1) / (verbs.length + 3) }));
}

// Visible progress proxies only. A suggested check is not independent
// verification. A proposed time is not a kept date.
export function rate(aim: Aim, signal: Signal): Judgment {
  if (aim !== "date" && aim !== "method" && aim !== "independent") throw Error("Unknown objective");
  if (signal === "silence")
    return { progress: -0.5, confidence: 0.25, reason: "No answer yet. The reason is unknown." };
  if (signal === "pause")
    return { progress: -0.5, confidence: 0.5, reason: "The other person put the question off." };
  if (signal === "pursue" && aim === "date")
    return { progress: -1, confidence: 0.8, reason: "Separate plans displaced a shared time." };
  if (signal === "plan" && aim === "date")
    return { progress: 0.5, confidence: 0.8, reason: "A specific time was proposed." };
  if (signal === "test" && aim !== "date")
    return { progress: aim === "method" ? 1 : 0.5, confidence: 0.8, reason: "A check was proposed." };
  if (signal === "ask" || signal === "challenge")
    return { progress: -0.5, confidence: 0.5, reason: "The other person still needs an answer." };
  return { progress: 0, confidence: 0, reason: "Help alone leaves the outcome unknown." };
}
