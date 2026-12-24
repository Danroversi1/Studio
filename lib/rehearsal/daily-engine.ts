// Daily v2 mirror of engine.ts. Historical source is pinned by the offline benchmarks.
import { encounters } from "./pair-encounters";
import { directed } from "./opening-moves";
import { stage } from "./drama";
import { createMind, observe, predict, type Mind } from "./mind";
import { createMemory, remember, type Memory } from "./memory";
import { decide, namedCast } from "./intentions";
import { dailyCast } from "./daily-seed";
import { societyPlan, societyShift } from "./society";
import { forParticipant, impact, validateBeats, type DirectorBeat } from "./director-beats";
import { bound } from "../sim/rules";
import { studyDays } from "./retests";
import type { Actor, Cue, Goal, Letter, Experiment, Exposure, Run, Seed, Step } from "./types";

const clamp = (value: number, max: number) => Math.min(max, Math.max(-max, value));
const attentionImpactForReport = 12;
function attentionImpact(cue: Cue) {
  if (cue.type === "Report") return attentionImpactForReport;
  if (cue.movement == null) return 8;
  return Number.isFinite(cue.movement) ? Math.min(8, Math.round(Math.abs(cue.movement) * 2)) : 0;
}

function recover(value: number, target: number, rate: number) {
  const gap = bound(target) - value;
  return bound(value + Math.sign(gap) * Math.ceil((Math.abs(gap) * rate) / 100));
}

type Incoming = { concern: string; letter: Letter };
// A rehearsal extension may queue private mail after the day's encounters.
// The ordinary replay remains available as an exact control.
export type DayFlow = {
  checks?: ReturnType<typeof import("./live-checks").liveChecks>;
  goals?: import("./goal-policy").GoalPolicy;
  recordEncounter?: import("./encounter-readings").RecordEncounter;
  elapsedDays?: number;
  extension?: number;
  mail: (actor: string, day: number) => Incoming[];
  endDay: (day: number, path: Run) => void;
};
type State = {
  stress: number;
  happiness: number;
  goal?: Goal;
  attention: Map<string, number>;
  memory: Memory;
  mind: Mind;
};
// Rehearse one assumption per person per day. Competing signals are never added
// together. Directional market links can change attention without changing scores.
function advance(
  a: Actor,
  s: State,
  day: number,
  start: number,
  ex: Exposure | undefined,
  today: string,
  named: ReturnType<typeof namedCast>,
  trial?: Experiment,
  mail?: Incoming[],
  director?: DirectorBeat,
  policy?: Seed["intentPolicy"],
  relationships?: Seed["relationships"],
  goals?: DayFlow["goals"],
  checks?: DayFlow["checks"],
): Step {
  const busy = day === start && a.scored;
  const active = a.concerns
    .map((c) => ({ c, level: c.intensity - (day - start) * c.fade }))
    .filter((p) => p.level > 0);
  const find = (id: string) => active.find((x) => x.c.id === id);
  for (const [id, v] of s.attention) s.attention.set(id, Math.trunc(v * 0.75));
  const focus = (c: Cue) => Math.abs(c.stress) + Math.abs(c.happiness) + (c.type === "Report" ? 2 : 1);
  // A director beat occupies the single scored slot, even on a future story day.
  // It never becomes a report, market reading, memory receipt or earned lesson.
  const cue = busy || director
    ? undefined
    : ex?.cues
        .filter(
          (c) =>
            find(c.concern) && !s.memory.seen.has(c.id) && (attentionImpact(c) || c.stress || c.happiness),
        )
        .sort(
          (l, r) =>
            focus(r) - focus(l) ||
            find(r.concern)!.level - find(l.concern)!.level ||
            l.id.localeCompare(r.id),
        )[0];
  // A reporter can notice a question without changing attention, scoring,
  // entering another person's scene or crowding out an actionable lead.
  const investigations = busy
    ? []
    : ex?.investigations?.filter(
        (i) => ex.through && ex.through <= today && i.date <= ex.through && find(i.concern),
      );
  let recalled: Step["recalled"];
  let impression: string | undefined;
  let attentionBeforeCue: number | undefined;
  if (cue) {
    const key = cue.concern;
    const impact = attentionImpact(cue);
    recalled = remember(s.memory, day, cue, find(key)!.c);
    const reading = s.memory.beliefs.get(key)?.previous;
    if (reading?.id === cue.id) impression = reading.reading;
    const change = cue.effect === "lower" ? -impact : impact;
    attentionBeforeCue = s.attention.get(key) ?? 0;
    s.attention.set(key, clamp(attentionBeforeCue + change, 15));
  }
  const link = director?.links?.find(l => l.actor === a.id);
  // Only the named concern gets attention. Use the existing decay on later
  // days. Never put this interpretation in the source ledger or the mail.
  if (director && link) {
    const prior = s.attention.get(link.concern) ?? 0;
    s.attention.set(link.concern, clamp(prior + 5 * director.intensity, 15));
  }
  // A named, delivered comparison can put the reader's own old question
  // back in focus. One attention signal a day, no extra mood score.
  const letter = !busy && !cue && !link && mail?.find((m) => find(m.concern));
  if (letter) {
    const id = letter.concern;
    s.attention.set(id, clamp((s.attention.get(id) ?? 0) + attentionImpactForReport, 15));
  }
  const burden = Math.min(
    12,
    Math.round(
      active
        .filter((p) => p.c.kind === "Fear")
        .map((x) => x.level)
        .sort((l, r) => r - l)
        .slice(0, 2)
        .reduce((total, v) => total + v, 0) / 15,
    ),
  );
  const before = s.stress;
  const scored = cue && (cue.stress || cue.happiness);
  const quiet = !busy && !director && !scored && day > 1 && a.rate > 0;
  const { survey, shift } = societyShift(ex, trial, quiet, today);
  let response = "Opening scores held. Quiet recovery begins on Day 2.";
  if (busy) response = "An approved score already exists. No extra response.";
  else if (director) {
    const change = impact(director.intensity, link?.reading);
    s.stress = bound(s.stress + change.stress);
    s.happiness = bound(s.happiness + change.happiness);
    response = "Director beat · " + director.text + " · Replaces the day’s cue or quiet recovery.";
  } else if (cue && scored) {
    s.stress = bound(s.stress + cue.stress);
    s.happiness = bound(s.happiness + cue.happiness);
    response = "Tried the existing stake reaction instead of recovery.";
  } else if (quiet) {
    s.stress = recover(s.stress, a.restStress + burden + shift, a.rate);
    s.happiness = recover(s.happiness, a.restHappiness - shift, a.rate);
    response =
      "Tried quiet recovery at " +
      a.rate +
      "% with " +
      burden +
      " points of unresolved fear in the stress target.";
  } else if (day > 1) response = "Recovery is set to zero.";
  if (cue && !scored) response += " The source affects attention only.";
  if (letter) response += " A private comparison brought an earlier report back to mind.";
  const crossing = before < a.threshold && s.stress >= a.threshold;
  // A lab receipt can change tomorrow's agenda, never today's evidence,
  // recovery or fear burden. Keep the concern available to later inputs.
  const finished = checks?.agenda(a.id, cue, link?.concern, mail);
  const available = finished ? active.filter(p => !finished(p.c.id)) : active;
  const { goal, changed, turn } = decide(a, s, available, day, named, cue, recalled, attentionBeforeCue, link, policy, relationships, goals);
  if (turn && s.goal && finished?.(s.goal.concern) && find(s.goal.concern))
    turn.why = "The lab comparison is complete. The wider question remains open.";
  if (letter && goal?.concern === letter.concern && turn?.kind === "redirect") {
    turn.why = "A message about this concern arrived as it took priority.";
  }
  s.goal = goal;
  return {
    day,
    actor: a.id,
    through: ex?.through ?? null,
    ...(director && { directorBeats: [forParticipant(director, a.id)] }),
    stress: s.stress,
    happiness: s.happiness,
    burden,
    goal,
    ...(mail?.length && {
      inbox: (letter ? [letter, ...mail.filter((m) => m !== letter)] : mail).map((m) => m.letter),
    }),
    changed,
    turn,
    crossing,
    cue,
    ...(investigations?.length && { investigations }),
    recalled,
    impression,
    response,
    survey,
    shift,
  };
}

export function run(
  seed: Seed,
  experiment?: Experiment | Experiment[],
  includeBackfill = false,
  flow?: DayFlow,
): Run {
  const beats = seed.directorBeats ?? [];
  const days = studyDays(flow?.extension, flow?.elapsedDays);
  const problem = validateBeats(seed, beats, flow?.elapsedDays);
  if (problem) throw Error(problem);
  const result: Run = { steps: [], scenes: [] };
  const actors = [...seed.actors].sort((a, b) => a.id.localeCompare(b.id));
  const states = new Map(
    actors.map((a) => [
      a.id,
      {
        stress: a.stress,
        happiness: a.happiness,
        attention: new Map(),
        mind: createMind(),
        memory: createMemory(a.concerns, seed.day),
      } as State,
    ]),
  );
  const predictFor = (observer: Actor, target: string, goal: Goal, day: number) =>
    predict(
      states.get(observer.id)!.mind,
      target,
      goal.tactic,
      observer.views.find((v) => v.partner === target)?.trust,
      day,
      { day: seed.day, expectations: observer.expectations },
    );
  const exposures = new Map(
    seed.exposures.map((e) => [
      e.actor + "/" + e.day,
      {
        ...e,
        cues: e.cues.filter(
          (c) =>
            e.through &&
            e.through <= seed.today &&
            c.date <= e.through &&
            (c.type === "Report" ||
              (c.recorded && c.recorded <= seed.today && (includeBackfill || c.recorded <= e.through))),
        ),
      },
    ]),
  );
  const seen = new Map<string, number>();
  let yesterday: Step[] = [];
  const staged = new Set<string>();
  const namedCastMembers = dailyCast(seed, actors);
  const pairs = seed.relationships && encounters(seed.relationships, actors, seed.withoutCarry, flow?.recordEncounter, flow?.goals);
  const trials = societyPlan(seed, experiment);
  for (let day = seed.day; day < seed.day + days; day++) {
    const steps = actors.map((a) =>
      advance(
        a,
        states.get(a.id)!,
        day,
        seed.day,
        exposures.get(a.id + "/" + day),
        seed.today,
        namedCastMembers,
        trials.get(a.id),
        flow?.mail(a.id, day),
        beats.find(b => b.day === day && b.actors.includes(a.id)),
        seed.intentPolicy,
        seed.relationships,
        flow?.goals,
        flow?.checks,
      ),
    );
    pairs?.adopt(steps, (step, goal) => {
      // A generic default pause with no named addressee can yield to an
      // actual exchange. Never override a hold, strain or a receding concern.
      const actor = actors.find(a => a.id === step.actor)!;
      const direction = seed.intentPolicy?.moves.find(m => m.actor === step.actor && m.concern === goal.concern);
      return step.stress < actor.threshold && direction?.tactic !== "pause" &&
        (states.get(step.actor)!.attention.get(goal.concern) ?? 0) > -5 &&
        !(goal.tactic === "pause" && direction !== undefined);
    });
    for (const step of steps) if (step.goal?.readingMove) states.get(step.actor)!.goal = step.goal;
    result.steps.push(...steps);
    pairs?.play(steps, result.scenes);
    // Only a named connection, an approved directed view, or two independent
    // encounters with the exact same source can bring two characters together.
    for (const [i, a] of actors.entries())
      for (let j = i + 1; j < actors.length; j++) {
        const b = actors[j],
          l = steps[i],
          r = steps[j],
          x = l.goal,
          y = r.goal;
        // Even on quiet days, a headline cannot give these partners an
        // unrelated second encounter or turn a held question into an action.
        if (!x || !y || pairs?.paired(a.id, b.id)) continue;
        // A private follow-up for one approved relationship never addresses a bystander.
        if (x.readingMove || y.readingMove) continue;
        // Seeing the same report cannot redirect a personal request to a bystander.
        if (seed.intentPolicy && ((directed(x.tactic) && !x.partners.includes(b.id)) ||
            (directed(y.tactic) && !y.partners.includes(a.id)))) continue;
        // A protagonist can receive yesterday's item a day later. Only
        // consider exact versions each side independently encountered.
        const joint: [Cue, Cue] | undefined =
          l.cue && l.cue.id === r.cue?.id
            ? [l.cue, r.cue]
            : l.cue && yesterday[j]?.cue?.id === l.cue.id
              ? [l.cue, yesterday[j].cue!]
              : r.cue && yesterday[i]?.cue?.id === r.cue.id
                ? [yesterday[i].cue!, r.cue]
                : undefined;
        const shared = joint?.[0];
        const named = x.partners.includes(b.id) || y.partners.includes(a.id);
        const related = a.views.some((v) => v.partner === b.id) || b.views.some((v) => v.partner === a.id);
        const contrast = joint && joint[0].effect !== joint[1].effect;
        if (!shared && !named && !related) continue;
        if (!contrast && x.tactic === y.tactic) continue;
        if (!shared && day !== seed.day && !l.changed && !r.changed && !l.crossing && !r.crossing) continue;
        const ls = states.get(a.id)!,
          rs = states.get(b.id)!;
        const left = predictFor(a, b.id, x, day),
          right = predictFor(b, a.id, y, day);
        const key = JSON.stringify([a.id, b.id, x.concern, y.concern, shared?.subject ?? "pair"]);
        const repeat = seen.has(key);
        // One staging per distinct combination of goals and visible actions.
        // Price fluctuations alone never book a second scene.
        const staging = JSON.stringify([key, x.tactic, y.tactic]);
        if (staged.has(staging) && !l.crossing && !r.crossing) continue;
        const thread = seen.get(key) ?? result.scenes.length;
        seen.set(key, thread);
        staged.add(staging);
        const cause = shared
          ? (l.cue?.id === r.cue?.id
              ? "Each independently encounters “"
              : "Both have now independently encountered “") +
            shared.title +
            "”. " +
            (contrast
              ? "The same movement pulls their concerns in opposite directions."
              : "They choose different ways to respond.")
          : named
            ? "An open concern names the other person. The meeting is hypothetical."
            : "A recorded relationship connects two competing choices.";
        const question = stage(a, x, b, y, left.expected, right.expected, repeat, shared?.title, joint);
        result.scenes.push({
          thread,
          day,
          left: a.id,
          right: b.id,
          cause,
          question,
          repeat,
          readings: [
            {
              observer: a.id,
              sourceDay: shared ? (shared.id === l.cue?.id ? day : day - 1) : undefined,
              target: b.id,
              ...left,
              observed: y.tactic,
              ...observe(ls.mind, b.id, day, left.expected, y.tactic),
            },
            {
              observer: b.id,
              sourceDay: shared ? (shared.id === r.cue?.id ? day : day - 1) : undefined,
              target: a.id,
              ...right,
              observed: x.tactic,
              ...observe(rs.mind, a.id, day, right.expected, x.tactic),
            },
          ],
        });
      }
    flow?.endDay(day, result);
    // A matched rehearsal can change the sender's stress *after* the same
    // visible act. Keep that day intact. Tomorrow still uses normal recovery.
    const branch = seed.afterSend;
    if (seed.emotionalFeedback && branch?.day === day) {
      const sent = steps.find((s) => s.actor === branch.actor);
      const message = sent?.dispatch?.recipient
        ? sent.dispatch
        : sent?.answer?.kind === "ask"
          ? sent.answer
          : null;
      if (
        !message ||
        message.request !== branch.request ||
        !Number.isSafeInteger(branch.stress) ||
        Math.abs(branch.stress) > 100
      )
        throw Error("Changed pressure comparison");
      states.get(branch.actor)!.stress = branch.stress;
    }
    yesterday = steps;
  }
  return result;
}
