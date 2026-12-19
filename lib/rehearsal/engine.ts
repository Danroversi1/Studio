import { bound } from "../sim/rules";
import {
  DAYS,
  type Actor,
  type Cue,
  type Experiment,
  type Exposure,
  type Goal,
  type Pressure,
  type Run,
  type Seed,
  type Step,
  type Tactic,
} from "./types";

const clamp = (value: number, max: number) => Math.min(max, Math.max(-max, value));
function recover(value: number, target: number, rate: number) {
  const gap = bound(target) - value;
  return bound(value + Math.sign(gap) * Math.ceil((Math.abs(gap) * rate) / 100));
}

type Impression = { day: number; title: string; reading: string; effect: Cue["effect"] };
type State = {
  stress: number;
  happiness: number;
  goal?: Goal;
  attention: Map<string, number>;
  memories: Map<string, Impression>;
  observed: Map<string, { day: number; tactic: Tactic; expected: Tactic }>;
  previousReading: Map<string, Cue["effect"]>;
};
const actions: Record<Tactic, string> = {
  press: "press for a decision",
  verify: "ask for evidence",
  consult: "ask for help",
  pause: "hold back",
};
const interpretation = (c: Cue) =>
  c.effect === "uncertain"
    ? "A lead worth checking, with no verdict yet."
    : c.effect === "raise"
      ? "This makes the question feel more urgent."
      : "There may be room to wait.";

// Rehearse one assumption per person per day. Competing signals are never added
// together. Directional market links can change attention without changing scores.
function advance(
  a: Actor,
  s: State,
  day: number,
  start: number,
  ex: Exposure | undefined,
  trial?: Experiment,
): Step {
  const busy = day === start && a.scored;
  const active = a.concerns
    .map((c) => ({ c, level: c.intensity - (day - start) * c.fade }))
    .filter((p) => p.level > 0);
  const find = (id: string) => active.find((x) => x.c.id === id);
  for (const [id, v] of s.attention) s.attention.set(id, Math.trunc(v * 0.75));
  const focus = (c: Cue) => Math.abs(c.stress) + Math.abs(c.happiness) + (c.type === "Report" ? 2 : 1);
  const cue = busy
    ? undefined
    : ex?.cues
        .filter((c) => find(c.concern))
        .sort(
          (l, r) =>
            focus(r) - focus(l) ||
            find(r.concern)!.level - find(l.concern)!.level ||
            l.id.localeCompare(r.id),
        )[0];
  let recalled: Step["recalled"];
  // A fractional move must not have the same force as a large reversal.
  // Limit the impact of repeated closes and leave the canonical scores alone.
  const impact =
    cue?.type === "Market" && cue.movement != null ? Math.min(8, Math.round(Math.abs(cue.movement) * 2)) : 8;
  if (cue && impact) {
    const key = cue.concern;
    const first = s.memories.get(key);
    const now = interpretation(cue);
    if (!first) s.memories.set(key, { day, title: cue.title, reading: now, effect: cue.effect });
    else if (first.effect !== cue.effect && s.previousReading.get(key) !== cue.effect) {
      recalled = {
        day: first.day,
        title: first.title,
        first: first.reading,
        now: now + " The earlier signal still needs independent verification.",
      };
    }
    s.previousReading.set(key, cue.effect);
    const change = cue.effect === "lower" ? -impact : cue.effect === "raise" ? impact : 12;
    s.attention.set(key, clamp((s.attention.get(key) ?? 0) + change, 15));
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
  const quiet = !busy && !scored && day > 1 && a.rate > 0;
  const survey =
    trial && trial.actor === a.id && quiet
      ? ex?.surveys.find((x) => x.region === trial.region && x.theme === trial.theme)
      : undefined;
  const shift = survey && trial ? (survey.trend === "better" ? -1 : 1) * trial.strength : 0;
  let response = "Opening scores held. Quiet recovery begins on Day 2.";
  if (busy) response = "An approved score already exists. No extra response.";
  else if (cue && scored) {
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
  if (cue && !scored)
    response += impact
      ? " The source affects attention only."
      : " The movement is too small to shift attention.";
  const crossing = before < a.threshold && s.stress >= a.threshold;
  const rank = ({ c, level }: (typeof active)[number]) =>
    level + (s.attention.get(c.id) ?? 0) + (s.goal?.concern === c.id ? 2 : 0);
  const top = active.sort((x, y) => rank(y) - rank(x) || y.level - x.level || x.c.id.localeCompare(y.c.id))[0]
    ?.c;
  const previous = s.goal;
  const goal = top ? plan(a, s, top, day, cue) : undefined;
  const changed = !!previous && (previous.concern !== goal?.concern || previous.tactic !== goal?.tactic);
  s.goal = goal;
  return {
    day,
    actor: a.id,
    through: ex?.through ?? null,
    stress: s.stress,
    happiness: s.happiness,
    burden,
    goal,
    changed,
    crossing,
    cue,
    recalled,
    response,
    survey,
    shift,
  };
}

function plan(a: Actor, s: State, c: Pressure, day: number, cue?: Cue): Goal {
  const pressure = s.attention.get(c.id) ?? 0;
  const fear = c.kind === "Fear";
  // Only an observed action can change the next plan. A difference of
  // opinion is an invitation to check an assumption, never a transfer of facts.
  const surprise = [...s.observed.values()].find((o) => o.day === day - 1 && o.expected !== o.tactic);
  const [tactic, why]: [Tactic, string] =
    s.stress >= a.threshold
      ? ["pause", "Stress reached the personal breaking point. Delay the decision."]
      : cue?.concern === c.id && cue.effect === "uncertain"
        ? ["verify", "Check the lead before relying on it."]
        : surprise && s.goal?.concern === c.id && s.goal.tactic === "press" && !cue
          ? [
              "consult",
              "Yesterday’s response was unexpected. Ask what would satisfy the other person before pressing again.",
            ]
          : pressure <= -5
            ? ["pause", "Recent signals make waiting less costly."]
            : pressure >= 5
              ? fear
                ? ["consult", "Seek a second opinion while the risk feels urgent."]
                : ["press", "Use the opening to secure a concrete commitment."]
              : fear
                ? ["verify", "Test the strongest unresolved fear before acting."]
                : ["press", "Turn the strongest aspiration into a concrete step."];
  const keep = s.goal?.concern === c.id && s.goal.tactic === tactic;
  return {
    concern: c.id,
    aim: c.title,
    test: c.test,
    kind: c.kind,
    commitment: c.commitment,
    stake: c.stake,
    tactic,
    why,
    since: keep ? s.goal!.since : day,
  };
}

const normalize = (s: string) =>
  " " +
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim() +
  " ";

// The observer predicts before seeing the choice. Neither the target's
// objectives nor their knowledge or ratings are inputs to the prediction.
function predict(a: Actor, own: Tactic, target: string, state: State) {
  const last = state.observed.get(target);
  const trust = a.views.find((v) => v.partner === target)?.trust;
  if (last) return { expected: last.tactic, basis: "Last saw this choice on Day " + last.day + "." };
  if (trust != null && trust < 50)
    return { expected: "pause" as const, basis: "Low trust in this direction suggests caution." };
  return {
    expected: own,
    basis: "No shared rehearsal yet. Projects their own choice onto the other person.",
  };
}

function sceneQuestion(
  a: string,
  x: Goal,
  b: string,
  y: Goal,
  expectedByA: Tactic,
  expectedByB: Tactic,
  repeat: boolean,
) {
  if (repeat && (expectedByA !== y.tactic || expectedByB !== x.tactic)) {
    const [observer, other, expected, actual] =
      expectedByA !== y.tactic
        ? ([a, b, expectedByA, y.tactic] as const)
        : ([b, a, expectedByB, x.tactic] as const);
    return (
      observer +
      " was counting on " +
      other +
      " to " +
      actions[expected] +
      ". When they " +
      actions[actual] +
      " instead, what does " +
      observer +
      " do with the original plan?"
    );
  }
  if (x.tactic === y.tactic) {
    return (
      "Both want to " +
      actions[x.tactic] +
      ". Would " +
      a +
      " still agree if " +
      b +
      " insisted on this condition? “" +
      y.test +
      "”"
    );
  }
  const [asking, waiting, request, condition] =
    x.tactic === "press" || (y.tactic !== "press" && x.tactic === "consult")
      ? ([a, b, x, y] as const)
      : ([b, a, y, x] as const);
  return (
    asking +
    " wants to " +
    actions[request.tactic] +
    " over “" +
    request.aim +
    "”. What can " +
    waiting +
    " promise before this condition is met? “" +
    condition.test +
    "”"
  );
}

export function run(seed: Seed, experiment?: Experiment, includeBackfill = false): Run {
  const result: Run = { steps: [], scenes: [] };
  const actors = [...seed.actors].sort((a, b) => a.id.localeCompare(b.id));
  const states = new Map(
    actors.map((a) => [
      a.id,
      {
        stress: a.stress,
        happiness: a.happiness,
        attention: new Map(),
        memories: new Map(),
        previousReading: new Map(),
        observed: new Map(),
      } as State,
    ]),
  );
  const exposures = new Map(
    seed.exposures.map((e) => [
      e.actor + "/" + e.day,
      includeBackfill
        ? e
        : {
            ...e,
            cues: e.cues.filter(
              (c) => c.type !== "Market" || (c.recorded && e.through && c.recorded <= e.through),
            ),
          },
    ]),
  );
  const seen = new Map<string, number>();
  let yesterday: Step[] = [];
  const staged = new Set<string>();
  const unique = new Set(
    actors
      .filter(
        (a) =>
          normalize(a.name).trim() &&
          actors.filter((b) => normalize(a.name) === normalize(b.name)).length === 1,
      )
      .map((a) => a.id),
  );
  const trial =
    experiment && seed.regions.includes(experiment.region) && [1, 2, 3].includes(experiment.strength)
      ? experiment
      : undefined;
  for (let day = seed.day; day < seed.day + DAYS; day++) {
    const steps = actors.map((a) =>
      advance(a, states.get(a.id)!, day, seed.day, exposures.get(a.id + "/" + day), trial),
    );
    result.steps.push(...steps);
    // Only a named connection, an approved directed view, or two independent
    // encounters with the exact same source can bring two characters together.
    for (const [i, a] of actors.entries())
      for (let j = i + 1; j < actors.length; j++) {
        const b = actors[j],
          l = steps[i],
          r = steps[j],
          x = l.goal,
          y = r.goal;
        if (!x || !y) continue;
        // A protagonist can receive yesterday's item a day later. Only
        // consider exact versions each side independently encountered.
        const joint =
          l.cue && l.cue.id === r.cue?.id
            ? [l.cue, r.cue]
            : l.cue && yesterday[j]?.cue?.id === l.cue.id
              ? [l.cue, yesterday[j].cue!]
              : r.cue && yesterday[i]?.cue?.id === r.cue.id
                ? [yesterday[i].cue!, r.cue]
                : undefined;
        const shared = joint?.[0];
        const mentions = (g: Goal, other: Actor) =>
          unique.has(other.id) && normalize(g.aim + " " + g.test).includes(normalize(other.name));
        const named = mentions(x, b) || mentions(y, a);
        const related = a.views.some((v) => v.partner === b.id) || b.views.some((v) => v.partner === a.id);
        const contrast = joint && joint[0].effect !== joint[1].effect;
        if (!shared && !named && !related) continue;
        if (!contrast && x.tactic === y.tactic) continue;
        if (!shared && day !== seed.day && !l.changed && !r.changed && !l.crossing && !r.crossing) continue;
        const ls = states.get(a.id)!,
          rs = states.get(b.id)!;
        const left = predict(a, x.tactic, b.id, ls),
          right = predict(b, y.tactic, a.id, rs);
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
        const question = sceneQuestion(a.name, x, b.name, y, left.expected, right.expected, repeat);
        result.scenes.push({
          thread,
          day,
          left: a.id,
          right: b.id,
          cause,
          question,
          repeat,
          readings: [
            { observer: a.id, target: b.id, ...left, observed: y.tactic },
            { observer: b.id, target: a.id, ...right, observed: x.tactic },
          ],
        });
        ls.observed.set(b.id, { day, tactic: y.tactic, expected: left.expected });
        rs.observed.set(a.id, { day, tactic: x.tactic, expected: right.expected });
      }
    yesterday = steps;
  }
  return result;
}
