import { actions } from "./drama";
import { routeProjection } from "./route-watch";
import { privateReading } from "./director-beats";
import { changedPerspectives, type PairSide } from "./frames";
import type { Inference, Run, Seed, Step } from "./types";

const key = (day: number, actor: string) => JSON.stringify([day, actor]);

// The director sees both readings together. Keep these cards off individual
// rows, which must never acquire the other person's private interpretation.
export function relationshipCards(path: Run, day: number, visible: ReadonlySet<string>) {
  const seen = new Set<string>();
  const cards = changedPerspectives(path, day).flatMap(({ left, right, perspective, question }) => {
    const id = JSON.stringify([left, right].sort());
    if (seen.has(id) || (!visible.has(left) && !visible.has(right))) return [];
    seen.add(id);
    // The source is ordered by gap. Only the widest visible one gets a question.
    return [{ id, morning: perspective.kind === "research", sides: perspective.sides,
      question: seen.size === 1 ? question : undefined }];
  });
  return cards.sort((a, b) => Number(b.morning) - Number(a.morning));
}

export function perspectiveLesson(side: PairSide, name: (id: string) => string) {
  return `With ${name(side.partner)} · “${side.before}” → “${side.after}” ${side.why}`;
}

// A reading can supply a goal without a meeting ever taking place. Its broad
// tactic is only a routing code. The approved task describes the actual plan.
export function readingPlan(step: Step, name: (id: string) => string) {
  const goal = step.goal;
  if (goal?.readingMove?.day !== step.day - 1) return;
  return `Plan after meeting ${name(goal.readingMove.partner)} on Day ${goal.readingMove.day} · ${goal.task}`;
}

// A private intention or a possible scene is not a performed action.
function choice(step: Step, who: string, observed: boolean) {
  const move = step.dispatch ?? step.answer ?? step.nextMove;
  if (move) return move.text;
  if (step.goal) return `${who} ${observed ? "chose" : "plans"} to ${actions[step.goal.tactic]}.`;
  if (step.turn?.kind === "release") return `${who} lets go of the previous aim.`;
  return `${who} has no active objective today.`;
}

function observations(path: Run) {
  const witnessed = new Set<string>();
  const played = new Map<string, PairSide[]>();
  const byObserver = new Map<string, Inference[]>();
  for (const scene of path.scenes) {
    if (scene.perspective) {
      for (const side of scene.perspective.sides) {
        const id = key(scene.day, side.actor);
        const sides = played.get(id) ?? [];
        if (!sides.some(s => s.partner === side.partner)) sides.push(side);
        played.set(id, sides);
      }
      continue;
    }
    for (const reading of scene.readings) {
      witnessed.add(key(scene.day, reading.target));
      const id = key(scene.day, reading.observer);
      const list = byObserver.get(id) ?? [];
      list.push(reading);
      byObserver.set(id, list);
    }
  }
  return { witnessed, byObserver, played };
}

// Trust belongs to one observer. A missing rating stays unknown, including
// when the other character has a rating in the opposite direction.
function trackTrust(seed: Seed) {
  const views = new Map(seed.actors.map(a => [
    a.id, new Map<string, number | null>(a.views.map(v => [v.partner, v.trust])),
  ]));
  return (step: Step) => {
    const own = views.get(step.actor)!;
    return (step.viewChanges ?? []).flatMap(change => {
      if (change.day !== step.day) return [];
      const before = own.get(change.partner);
      const after = change.view.trust;
      own.set(change.partner, after);
      if (before == null || after == null || before === after) return [];
      return [{ partner: change.partner, before, after }];
    });
  };
}

function memory(step: Step, readings: Inference[], name: (id: string) => string) {
  const lessons: string[] = [];
  if (step.recalled) {
    const { previous, now } = step.recalled;
    lessons.push(`Day ${previous.day} · ${previous.reading} Today · ${now}`);
  }
  for (const r of readings) {
    if (r.observed !== r.expected || r.nextExpected !== r.expected) {
      lessons.push(`Expected ${name(r.target)} to ${actions[r.expected]}. Saw them ${actions[r.observed]}. ${r.update}`);
    }
  }
  for (const c of step.viewChanges ?? []) {
    if (c.day === step.day) lessons.push(`${name(c.partner)} · ${c.why}`);
  }
  return lessons;
}

function received(s: Step, name: (id: string) => string) {
  return [
    ...(s.labReplies ?? []).map(r => "Lab · " + r.text),
    ...(s.inbox ?? []).map(m => m.text),
    ...(s.feedback ?? []).map(m => `Reply from ${name(m.from)} · ${m.text}`),
    ...(s.notices ?? []).map(m => m.text),
  ];
}

// The recap and a saved episode packet can show a short, attributed trail.
// The engine retains the full history. A director's premise alone is never
// a lesson, and undelivered replies don't appear here.
export function lessonTrail(seed: Seed, path: Run, through: number, actors?: Set<string>) {
  const names = new Map(seed.actors.map(a => [a.id, a.name]));
  const name = (id: string) => names.get(id) ?? "Unknown character";
  const { byObserver, played } = observations(path);
  const history = new Map<string, string[]>(), learned: string[] = [];
  for (const s of path.steps) {
    if (s.day > through || (actors && !actors.has(s.actor))) continue;
    const readings = byObserver.get(key(s.day, s.actor)) ?? [];
    const outlooks = (played.get(key(s.day, s.actor)) ?? []).flatMap(side =>
      side.before !== side.after && (!actors || actors.size === 1 || actors.has(side.partner))
        ? [perspectiveLesson(side, name)] : []);
    const routes = routeProjection(seed, s, name, actors);
    const entries = [...memory(s, readings, name), ...received(s, name), ...outlooks, ...routes.lessons]
      .map(line => name(s.actor) + " · Day " + s.day + " · " + line);
    if (s.day === through) learned.push(...entries);
    else if (entries.length) history.set(s.actor, [...history.get(s.actor) ?? [], ...entries].slice(-3));
  }
  return { carried: [...history.values()].flat(), learned };
}

function evidence(s: Step, name: (id: string) => string) {
  return [
    ...(s.cue ? [`${s.cue.type} · ${s.cue.title}`] : []),
    ...(s.silence ? [`Waiting · ${s.silence.reading}`] : []),
    ...(s.relief ? [`Relief from ${s.relief.reason} · ${s.relief.drop} points of waiting stress eased.`] : []),
    ...received(s, name),
    ...(s.observations ?? []).filter(o => o.actor === s.actor && o.day === s.day).map(o => o.text),
  ];
}

function project(seed: Seed, path: Run) {
  const cast = new Map(seed.actors.map(a => [a.id, a]));
  const name = (id: string) => cast.get(id)?.name ?? "Unknown character";
  const trust = trackTrust(seed);
  const previous = new Map(seed.actors.map(a => [a.id, a.stress]));
  const { witnessed, byObserver, played } = observations(path);
  const result = new Map<string, WatchMoment>();
  for (const s of [...path.steps].sort((a, b) => a.day - b.day)) {
    const person = cast.get(s.actor);
    if (!person) continue;
    const id = key(s.day, s.actor);
    const readings = byObserver.get(id) ?? [];
    const before = previous.get(s.actor)!;
    previous.set(s.actor, s.stress);
    const ratings = trust(s).map(v => ({ ...v, name: name(v.partner) }));
    const events = (s.directorBeats ?? []).filter(b => b.day === s.day && b.actors.includes(s.actor));
    const decision = s.dispatch ?? s.answer ?? s.nextMove;
    const sides = played.get(id) ?? [];
    const outlooks = sides.filter(side => side.before !== side.after).map(side => perspectiveLesson(side, name));
    const routes = routeProjection(seed, s, name);
    const adopted = routes.plan ?? readingPlan(s, name);
    const planned = !adopted && sides.length && s.goal && !decision && !witnessed.has(id);
    const original = choice(s, person.name, witnessed.has(id));
    const acts = [...sides.map(side => side.action), ...routes.actions];
    if (decision || (!adopted && witnessed.has(id))) acts.push(original);
    const action = acts.length ? acts.join(" ") : adopted ? person.name + " · " + adopted : original;
    const task = adopted ? (acts.length ? adopted : undefined) : decision ? undefined : s.goal?.task;
    const lessons = [...memory(s, readings, name), ...routes.lessons];
    const learned = evidence(s, name);
    const important = !!(routes.actions.length || events.length || s.changed || s.crossing || decision || s.goal?.started === s.day ||
      learned.length || lessons.length || readings.length || ratings.length || witnessed.has(id) || sides.length || adopted);
    const reason = decision?.why ?? [s.turn?.why, s.goal?.why].filter((value, i, arr) =>
      value && arr.indexOf(value) === i).join(" ");
    const encounters = [...readings.map(r => name(r.target)), ...sides.map(side => name(side.partner))];
    for (const met of routes.met) if (!encounters.includes(met)) encounters.push(met);
    result.set(id, {
      day: s.day, actor: s.actor, name: person.name, action, reason, aim: s.goal?.aim,
      task, before, stress: s.stress, happiness: s.happiness,
      crossing: s.crossing, events, important, ratings, lessons, learned, reading: privateReading(s), differences: [],
      ...(sides.length && { outlooks }),
      ...(planned && { plan: original }),
      encounters: encounters.sort(),
    });
  }
  return result;
}

// Compare each participant only with their own control on the same story day.
// Include later consequences even when the director event fell on an earlier day.
function compare(row: WatchMoment, base: WatchMoment) {
  const lines = row.differences;
  if (row.action !== base.action) lines.push(base.action);
  if (row.reading.length && row.task !== base.task && base.task) lines.push("Plan · " + base.task);
  if (row.reading.length && row.reason !== base.reason && base.reason) lines.push("Why · " + base.reason);
  if (row.aim !== base.aim) lines.push(base.aim ? "Aim · " + base.aim : "No active aim.");
  if (row.crossing !== base.crossing)
    lines.push(base.crossing ? "Crossed the breaking point." : "No crossing.");
  const contrast = (a: string[], b: string[], empty: string) => {
    if (JSON.stringify(a) !== JSON.stringify(b)) lines.push(...(b.length ? b : [empty]));
  };
  const encounters = (r: WatchMoment) => r.encounters.map(n => "Encounter with " + n);
  contrast(encounters(row), encounters(base), "No encounter.");
  contrast(row.lessons, base.lessons, "No change of understanding.");
  contrast(row.outlooks ?? [], base.outlooks ?? [], "No change in this person’s reading of the relationship.");
  contrast(row.learned, base.learned, "No new information.");
  const trust = (r: WatchMoment) => r.ratings.map(v => `Trust in ${v.name} · ${v.before} → ${v.after}`);
  contrast(trust(row), trust(base), "No recorded trust change.");
  if (lines.length) row.important = true;
  if (row.stress !== base.stress) lines.push("Stress " + base.stress);
  if (row.happiness !== base.happiness) lines.push("Happiness " + base.happiness);
}

export function watchTimeline(seed: Seed, path: Run, baseline: Run) {
  const control = path === baseline ? undefined : project(seed, baseline);
  const days = new Map<number, WatchMoment[]>();
  for (const [id, row] of project(seed, path)) {
    const base = control?.get(id);
    if (base) compare(row, base);
    const rows = days.get(row.day) ?? [];
    rows.push(row);
    days.set(row.day, rows);
  }
  return [...days].map(([day, rows]) => ({ day, rows }));
}

export type WatchMoment = {
  day: number;
  actor: string;
  name: string;
  action: string;
  plan?: string;
  outlooks?: string[];
  reason: string;
  aim?: string;
  task?: string;
  before: number;
  stress: number;
  happiness: number;
  crossing: boolean;
  events: NonNullable<Step["directorBeats"]>;
  reading: string[];
  important: boolean;
  ratings: { partner: string; name: string; before: number; after: number }[];
  lessons: string[];
  learned: string[];
  differences: string[];
  encounters: string[];
};
