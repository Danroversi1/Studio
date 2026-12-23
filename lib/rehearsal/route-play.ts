// A separate action experiment. No changes to live staging or to saved runs.
import { comparison } from "./learning-benchmark";
import { movementForGoal, type Aim, type Judgment } from "./goal-judge";
import { priors, rate, type Move, type Role, type Signal } from "./route-policy";
import type { Input } from "./route-fixture";
import type { FrameKind, RelationshipFrame } from "./frames";
import type { Step } from "./types";

type Owner = { actor: string; partner: string; concern: string; role: Role; aim: Aim;
  intensity: number; committed: boolean; kind: FrameKind };
export type Act = Owner & { id: string; day: number; move: Move };
export type Receipt = { source: Act; day: number; signal: Signal; witness?: string };
export type Credit = Receipt & Judgment & { delta: number; omitted: boolean };
type Rank = { move: Move; score: number }[];
export type Choice = { act: Act; incoming?: Move; before: Rank; ranked: Rank; evidence: Receipt[];
  visible: boolean; eligible: boolean };
type Replay = { ignoreAt?: string; omitSource?: string };
const round = (x: number) => Math.round(x * 1e9) / 1e9;
export const scope = (a: Owner) => JSON.stringify([a.actor, a.partner, a.concern, a.role, a.kind]);

// Take the first real invitation in each frame and the actors' daily agendas.
// Neither the baseline answers nor its suggested return dates enter the ledger.
export function world(input: Input) {
  const { seed, delay, objectives } = input;
  const { path } = comparison.play(seed, false);
  const first = (kind: FrameKind) => path.scenes.find(s => s.perspective?.kind === kind)?.day;
  const openings = seed.relationships!.frames.flatMap(frame => {
    const day = first(frame.kind);
    return day ? [{ frame, day: day + delay[frame.kind] }] : [];
  });
  return { seed, objectives, steps: path.steps, openings };
}
export type World = ReturnType<typeof world>;

function person(w: World, frame: RelationshipFrame, day: number, role: Role) {
  const lead = role === "initiator";
  const actor = lead ? frame.other : frame.hub, partner = lead ? frame.hub : frame.other;
  const a = w.seed.actors.find(x => x.id === actor)!;
  const step = w.steps.find(x => x.actor === actor && x.day === day)!;
  const aim = frame.kind === "home" ? "date" : lead ? "method" : "independent";
  const objectives = new Map(w.objectives);
  const matches = a.concerns.filter(c => objectives.get(c.id) === aim);
  if (matches.length !== 1 || (lead && matches[0].id !== frame.concern)) throw Error("Ambiguous route");
  const c = matches[0], intensity = c.intensity - (day - w.seed.day) * c.fade;
  const hold = w.seed.intentPolicy?.moves.some(m =>
    m.actor === actor && m.concern === c.id && m.tactic === "pause");
  if (intensity <= 0 || hold || step.stress >= a.threshold || !step.goal ||
      (lead && (step.goal.concern !== c.id || !step.goal.partners.includes(partner) ||
        step.goal.tactic === "pause"))) return;
  const owner: Owner = { actor, partner, concern: c.id, role, kind: frame.kind, aim,
    intensity, committed: !!c.commitment };
  return { owner, step, side: lead ? frame.policy.other : frame.policy.hub,
    strained: step.stress >= a.threshold - 10 };
}
type Person = NonNullable<ReturnType<typeof person>>;
function busy(step: Step) {
  return !!(step.cue || step.recalled || step.directorBeats?.length || step.inbox?.length ||
    step.turn?.kind === "respond");
}

export function playRoutes(w: World, learning: boolean, replay: Replay = {}) {
  const choices: Choice[] = [], receipts: Receipt[] = [], credits: Credit[] = [];
  const acts: Act[] = [];
  const observed = new Set<string>();
  function observe(source: Act, day: number, witness?: Act) {
    if (observed.has(source.id) || source.day > day || (witness &&
        (witness.actor !== source.partner || witness.partner !== source.actor ||
         witness.kind !== source.kind || witness.day !== day)) ||
        (!witness && (day <= source.day || source.move === "pause" || source.move === "pursue")))
      throw Error("Invalid receipt");
    observed.add(source.id);
    const receipt: Receipt = { source, day, signal: witness?.move ?? "silence", witness: witness?.id };
    receipts.push(receipt);
    if (!learning) return;
    const rating = rate(source.aim, receipt.signal);
    const spent = credits.filter(c => c.source.actor === source.actor && c.source.concern === source.concern)
      .reduce((sum, c) => sum + Math.abs(c.delta), 0);
    const { delta } = movementForGoal(source.intensity, source.committed, rating, round(spent));
    const omitted = replay.omitSource === source.id;
    credits.push({ ...receipt, ...rating, omitted, delta: omitted ? 0 : delta });
  }

  function choose(p: Person, incoming: Move | undefined, distracted: boolean, final: boolean) {
    const { owner, step, side, strained } = p;
    const { kind, role } = owner, { day } = step;
    const id = JSON.stringify([day, owner.actor, owner.partner, owner.concern, role, kind]);
    const before = priors({ role, kind, incoming, side, strained, distracted, final });
    const evidence = receipts.filter(r => r.day < day && scope(r.source) === scope(owner));
    const eligible = !busy(step) && replay.ignoreAt !== id;
    const usable = eligible ? credits.filter(c => c.day < day && scope(c.source) === scope(owner)) : [];
    const ranked = before.map(({ move, score }) => ({ move,
      score: round(score + usable.filter(c => c.source.move === move).reduce((n, c) => n + c.delta, 0)) }))
      .sort((a, b) => b.score - a.score);
    const act = { ...owner, id, day, move: ranked[0].move };
    // Withholding an approach never creates a meeting or a witnessed statement.
    const visible = role === "responder" || act.move !== "pause";
    choices.push({ act, before, ranked, incoming, evidence, eligible, visible });
    if (visible) acts.push(act);
    return act;
  }

  type Thread = { frame: RelationshipFrame; day: number; last?: Act; closed?: boolean };
  const threads: Thread[] = w.openings.map(x => ({ ...x })).sort((a, b) =>
    Number(a.frame.kind === "home") - Number(b.frame.kind === "home"));
  for (let day = 1; day <= 30; day++) {
    let distracted = false;
    for (const t of threads) {
      const offset = day - t.day;
      if (t.closed || ![0, 1, 3, 7].includes(offset) || (offset && !t.last)) continue;
      const lead = person(w, t.frame, day, "initiator");
      const reply = person(w, t.frame, day, "responder");
      if (!lead || !reply) continue;
      const home = t.frame.kind === "home";
      const ask = choose(lead, t.last?.move, false, offset === 7);
      if (ask.move === "pause") {
        // A real opportunity elapsed with no contact. The responder learns
        // only that no reply arrived, never the initiator's private choice.
        if (t.last && t.last.move !== "pause" && !observed.has(t.last.id)) observe(t.last, day);
        continue;
      }
      if (t.last && !observed.has(t.last.id)) observe(t.last, day, ask);
      if (ask.move === "pursue") { t.closed = true; continue; }
      const answer = choose(reply, ask.move, home && distracted, offset === 7);
      observe(ask, day, answer);
      if (!home) distracted = !w.seed.withoutCarry && answer.move === "pause";
      t.last = answer;
      t.closed = answer.move === "pursue" || (ask.move === answer.move && answer.move === (home ? "plan" : "test"));
    }
  }
  return { choices, receipts, credits, acts };
}
export type Arm = ReturnType<typeof playRoutes>;
