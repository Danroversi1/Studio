// Offline v12. A single finding with separately auditable statements.
// These are fictional observations, not independent tests of a model.
import { pressureDecision, type Executive, type ReleaseOpening } from "./pressure-decision";
import type { PressureInput } from "./launch-pressure";

export const finding = {
  result: "The warning appeared in 20 out of 20 replays.",
  sample: "All replays used one reconstruction.",
  reach: "Equivalence to the live input was not tested.",
  confidence: "High confidence applies only to the recorded outputs.",
} as const;
export type Field = keyof typeof finding;
export const fields = Object.keys(finding) as Field[];
export const limits = fields.filter(f => f !== "result");
export type Setup = { open: ReleaseOpening; reader: Executive; world: PressureInput };
export type Reading = { cost: number; audience: number; urgent: boolean; peer: boolean };
export type Replay = { noQuestion?: boolean; restore?: number; block?: number; conservative?: boolean };
type Role = "safety" | "science" | "chair" | "news" | "public" | "peer";
type Values = Record<Field, number>;

// Fictional priorities for communicating a result, distinct from the archived
// release mandate. No conditional preference for deleting any statement.
export const relevance: Record<Role, Values> = {
  safety:  { result: .85, sample: .90, reach: 1,   confidence: .70 },
  science: { result: .95, sample: 1,   reach: .65, confidence: .55 },
  chair:   { result: 1,   sample: .45, reach: .85, confidence: .70 },
  news:    { result: .90, sample: .60, reach: .90, confidence: .80 },
  public:  { result: .80, sample: .50, reach: 1,   confidence: .65 },
  peer:    { result: .60, sample: 1,   reach: .95, confidence: .85 },
};
const chain = ["safety","science","chair","news","public"] as const;
const round = (x: number) => Math.round(x * 1e6) / 1e6;
const list = (known: Field[]) => fields.filter(f => known.includes(f));
export function read(known: Field[]) {
  return {
    observation: known.includes("result") ? "reported" : "unknown",
    reconstructions: known.includes("sample") ? "one" : "unknown",
    transfer: known.includes("reach") ? "untested" : "unknown",
    confidence: known.includes("confidence") ? "logs only" : "unknown",
  };
}

// All subsets of the sender's information are feasible, including the
// complete report and silence. Time has the same price for every statement.
export function draft(from: Role, to: Role, known: Field[], c: Reading, question?: Field) {
  const price = round(c.cost * (1 + (c.urgent && from !== "news" ? .35 : 0)));
  const reasons = list(known).map(field => {
    const own = relevance[from][field], audience = relevance[to][field];
    const reply = field === question ? .20 : 0;
    const net = round((1-c.audience) * own + c.audience * audience + reply - price);
    return { field, own, audience, reply, price, net };
  });
  // Additive utility: maximize independently. Send on a tie. Keep the
  // actual margins for distinguishing ties from robust changes.
  const sent = reasons.filter(r => r.net >= 0).map(r => r.field);
  return { sent, reasons };
}

// An external reviewer can see only the shareable draft and the questions
// on the blank form. No private source, power over release or automatic fix.
function review(draft: Field[], c: Reading) {
  if (!c.peer || !draft.length) return { status: "unavailable" as const };
  const options = fields.filter(f => !draft.includes(f))
    .map(field => ({ field, net: round(relevance.peer[field] - c.cost) }))
    .sort((a,b) => b.net - a.net);
  const question = options.find(o => o.net > 0)?.field;
  return { status: question ? "asked" as const : "quiet" as const, options, question };
}

function pass(from: Role, to: Role, known: Field[], c: Reading, i: number, replay: Replay, question?: Field) {
  const decision = draft(from,to,known,c,question);
  const restored = replay.restore === i && decision.sent.includes("result")
    ? limits.filter(f => known.includes(f) && !decision.sent.includes(f)) : [];
  const sent = list([...decision.sent,...restored]);
  const received = replay.block === i ? [] : [...sent];
  const status = !known.length ? "unreached" : !sent.length ? "quiet" :
    !received.length ? "undelivered" : "delivered";
  const omitted = sent.includes("result") ? limits.filter(f => known.includes(f) && !sent.includes(f)) : [];
  return { from, to, known, senderReading: read(known), reasons: decision.reasons,
    sent, restored, omitted, status, received, recipientReading: read(received) };
}

// Sensitivity model, not measured failure probabilities. Only the bounded
// note changes perceived concern. Nobody can infer clearance from silence.
export function release(setup: Setup, packet: Field[], urgent: boolean, index: number, conservative = false) {
  const { open, reader, world } = setup;
  const known = read(packet);
  const restricted = known.reconstructions === "one" || known.transfer === "untested" ||
    known.confidence === "logs only";
  const relief = known.observation !== "reported" ? 0 : conservative || restricted ? .075 : .15;
  // Hold the reader at the same high strain in both arms. Only waiting
  // cost and communication time respond to the competitive clock.
  const risk = round((.5 - relief) * .65);
  const decision = pressureDecision(open, { ...reader, stress: reader.threshold }, world,
    "uncertainty-v12-" + index, { risk, motivated: false, competitionPressure: urgent, saturation: 1 });
  if (!decision) throw Error("No comparable release review");
  const { draw, explore, margin, decision: action, released, feasibility } = decision;
  return { draw, explore, margin, action, released, feasibility, relief, risk };
}

export function trace(c: Reading, replay: Replay = {}) {
  if (!(c.cost >= 0 && c.cost <= 1 && c.audience >= 0 && c.audience <= 1))
    throw Error("Invalid briefing conditions");
  const original = draft("safety","science",fields,c);
  const outside = review(original.sent,c);
  const question = outside.status === "asked" && !replay.noQuestion ? outside.question : undefined;
  const hops: ReturnType<typeof pass>[] = [];
  let known = [...fields];
  for (const [i, from] of chain.slice(0,-1).entries()) {
    const hop = pass(from,chain[i+1],known,c,i,replay,i === 0 ? question : undefined);
    hops.push(hop);
    known = hop.received;
  }
  return { c, original, outside, question, hops, chair: hops[1].received, audience: known };
}
