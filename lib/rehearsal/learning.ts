// Offline comparison. Only Attribution comes from a judge. The caller supplies
// one frozen path, including the decisions that were actually made. A probe
// asks what someone would do next and never supplies its own consequences.
const actions = ["wait", "verify", "confront", "escalate", "conceal"] as const;
export type Action = (typeof actions)[number];
export type Values = Partial<Record<Action, number>>;
type Context = { actor: string; situation: string };
export type Policy = Context & { prior: Values };
export type Probe = Context & { id: string; day: number; recipient?: string; fact?: string };
export type Decision = Probe & { action: Action; performed?: string; aims: { id: string; weight: number }[] };
// A receipt in the actor's own action log, independent of any later outcome.
export type Witness = { actor: string; decision: string; day: number };
export type Observation = {
  id: string; // this person's dated observation of one version
  actor: string;
  day: number; // receipt, even if the event happened earlier
  outcome: string; // stable across syndication, distinct for a subsequent correction
  text: string;
  exclusions?: { decision: string; reason: string }[];
};
export type Attribution = {
  decision: string;
  observation: string;
  basis?: "observed" | "timing" | "unclear";
  cause: string; // perceived cause, never the hidden world's explanation
  confidence: number;
  progress: { aim: string; value: number }[];
};
export type Trial = {
  seed: string;
  policies: Policy[];
  decisions: Decision[];
  witnesses: Witness[];
  observations: Observation[];
  attributions: Attribution[];
  probes: Probe[];
};
type Component = { aim: string; weight: number; value: number };
export type Lesson = {
  decision: string;
  observation: string;
  day: number;
  reason:
    | "unavailable"
    | "infeasible"
    | "unclear"
    | "ambiguous"
    | "duplicate"
    | "aims"
    | "neutral"
    | "limit"
    | "unchanged"
    | "updated";
  delta: number;
  actor?: string;
  situation?: string;
  action?: Action;
  decisionDay?: number;
  witnessed?: string;
  cause?: string;
  basis?: Attribution["basis"];
  confidence?: number;
  components?: Component[];
  reward?: number;
  before?: number;
  after?: number;
};
export type Choice = Probe & {
  off: Action;
  on: Action;
  draw: number;
  tieOrder: Action[];
  explore: boolean;
  before: Values;
  after: Values;
  lessons: string[];
};

const valid = (id: string) => typeof id === "string" && !!id.trim();
const day = (n: number) => Number.isSafeInteger(n) && n > 0;
const context = (c: Context) => JSON.stringify([c.actor, c.situation]);
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const round = (n: number) => Math.round(n * 1e9) / 1e9;
const cap = (n: number, limit = 1) => Math.max(-limit, Math.min(limit, n));

function index<T>(rows: T[], key: (row: T) => string) {
  const map = new Map<string, T>();
  for (const row of rows) {
    const id = key(row);
    if (!valid(id) || map.has(id)) throw Error("Missing or ambiguous rehearsal identity");
    map.set(id, row);
  }
  return map;
}

// Candidate membership is independent of the proposed explanation. At daily
// resolution a same-day action and receipt have no defensible ordering.
export function creditOptions(
  o: Observation,
  { decisions, witnesses, observations }: Pick<Trial, "decisions" | "witnesses" | "observations">,
) {
  if ("credits" in o || (o.exclusions !== undefined && !Array.isArray(o.exclusions)))
    throw Error("Use only reasoned exclusions");
  if (!valid(o.actor) || !day(o.day)) return [];
  // A reprint cannot make an action taken after learning the news into its cause.
  const first = observations.reduce(
    (cutoff, earlier) =>
      earlier.actor === o.actor && earlier.outcome === o.outcome ? Math.min(cutoff, earlier.day) : cutoff,
    o.day,
  );
  const own = witnesses.filter((w) => w.actor === o.actor && day(w.day) && w.day < first);
  const possible = decisions.filter(
    (d) =>
      d.actor === o.actor &&
      d.fact !== o.id &&
      day(d.day) &&
      d.day < first &&
      own.some((w) => w.decision === d.id && w.day >= d.day),
  );
  if (possible.some((d) => !actions.includes(d.action))) throw Error("Unknown action");
  const excluded = new Set<string>();
  for (const e of o.exclusions ?? []) {
    if (!e || !valid(e.reason) || excluded.has(e.decision) || !possible.some((d) => d.id === e.decision))
      throw Error("Invalid action exclusion");
    excluded.add(e.decision);
  }
  return possible.filter((d) => !excluded.has(d.id)).sort((a, b) => a.day - b.day || compare(a.id, b.id));
}

export function feasible(p: Probe, prior: Values, seen: Map<string, Observation>) {
  const fact = p.fact && seen.get(p.fact);
  const values: Values = { wait: prior.wait ?? 0 };
  for (const action of actions) {
    if (prior[action] === undefined) continue;
    if (action === "conceal" && (!fact || fact.actor !== p.actor || fact.day > p.day)) continue;
    if (
      (action === "confront" || action === "escalate") &&
      (!p.recipient || !valid(p.recipient) || p.recipient === p.actor)
    )
      continue;
    values[action] = prior[action];
  }
  return values;
}

// Every authorized aim needs a reading, including costs. A judge cannot
// replace an inconvenient aim, omit it or choose its weight.
function appraisal(aims: Decision["aims"], progress: Attribution["progress"]) {
  if (
    !aims.length ||
    !Array.isArray(progress) ||
    progress.length !== aims.length ||
    progress.some((row) => !row || !valid(row.aim))
  )
    return;
  const total = aims.reduce((sum, a) => sum + a.weight, 0);
  if (!Number.isFinite(total) || total <= 0) return;
  const values = new Map(progress.map((p) => [p.aim, p.value]));
  const components: Component[] = [];
  for (const { id, weight } of aims) {
    const value = values.get(id);
    if (
      !valid(id) ||
      !Number.isFinite(weight) ||
      weight <= 0 ||
      value === undefined ||
      !Number.isFinite(value) ||
      Math.abs(value) > 1
    )
      return;
    components.push({ aim: id, weight: weight / total, value });
    values.delete(id);
  }
  const reward = round(cap(components.reduce((n, c) => n + c.weight * c.value, 0)));
  return { components, reward };
}

// A draw belongs to one actor and choice. Reordering other characters,
// inserting a quiet day for another actor or switching learning off cannot
// advance a shared random stream.
function sample(seed: string, p: Probe) {
  let state = 2166136261;
  for (const ch of JSON.stringify([seed, p.actor, p.situation, p.day, p.id])) {
    state = Math.imul(state ^ ch.codePointAt(0)!, 16777619);
  }
  return (state >>> 0) / 4294967296;
}

// One stable seeded ranking per probe. Dropping a third tied option must
// never swap two unchanged leaders. Exploration uses its own draw.
export function preferred(v: Values, tieOrder: Action[]) {
  const top = Math.max(...Object.values(v));
  return tieOrder.find((a) => v[a] === top)!;
}

export function probe(p: Probe, seed: string, before: Values, trace: Lesson[]): Choice {
  const after = { ...before };
  const lessons: string[] = [];
  for (const l of trace) {
    if (
      l.actor !== p.actor ||
      l.situation !== p.situation ||
      l.day >= p.day ||
      !l.delta ||
      !l.action ||
      before[l.action] === undefined
    )
      continue;
    after[l.action] = l.after;
    lessons.push(l.observation);
  }
  const draw = sample(seed, p);
  const tieOrder = actions
    .map((action) => ({ action, rank: sample("tie:" + action + ":" + seed, p) }))
    .sort((a, b) => a.rank - b.rank)
    .map((a) => a.action);
  const explore = draw < 0.05;
  const options = actions.filter((a) => before[a] !== undefined);
  const choose = (v: Values) =>
    explore ? options[Math.floor(draw * 20 * options.length)] : preferred(v, tieOrder);
  return { ...p, on: choose(after), off: choose(before), draw, tieOrder, explore, before, after, lessons };
}

// The 30-day sensitivity report uses exactly the scorer's recurrence.
export function movement(before: number, reward: number, confidence: number, spent: number) {
  if (!reward || spent >= 0.05) return before;
  return round(cap(before + cap(0.1 * confidence * (reward - before), 0.05 - spent)));
}

export function compareLearning(trial: Trial): { trace: Lesson[]; choices: Choice[] } {
  const { decisions, witnesses, observations, probes, policies, seed } = trial;
  const acts = index(decisions, (d) => d.id),
    seen = index(observations, (o) => o.id),
    priors = index(policies, context);
  index(probes, (p) => p.id);
  if (
    !valid(seed) ||
    [...probes, ...decisions, ...observations].some((r) => !valid(r.actor) || !day(r.day)) ||
    [...probes, ...decisions].some((p) => !valid(p.situation)) ||
    observations.some((o) => !valid(o.outcome) || !valid(o.text)) ||
    decisions.some((d) => !actions.includes(d.action)) ||
    !Array.isArray(witnesses) ||
    witnesses.some((w) => {
      const d = acts.get(w.decision);
      return !d || !valid(w.actor) || !day(w.day) || w.day < d.day;
    }) ||
    policies.some(
      (p) =>
        !valid(p.actor) ||
        !valid(p.situation) ||
        Object.keys(p.prior).some((k) => !actions.includes(k as Action)) ||
        Object.values(p.prior).some((v) => !Number.isFinite(v) || Math.abs(v) > 1),
    )
  )
    throw Error("Invalid rehearsal opening");
  const options = (p: Probe) => feasible(p, priors.get(context(p))?.prior ?? {}, seen);
  const eligible = new Map(
    observations.map((o) => [o.id, new Set(creditOptions(o, trial).map((d) => d.id))]),
  );
  const preferences = new Map<string, number>();
  const spent = new Map<string, number>();
  const credited = new Set<string>();
  const judgements = new Map<string, Set<string>>();
  for (const a of trial.attributions) {
    const o = seen.get(a.observation),
      d = acts.get(a.decision);
    // A rejected cross-actor reference cannot invalidate an authorized reading.
    if (!o || !d || !eligible.get(o.id)!.has(d.id)) continue;
    const claims = judgements.get(a.observation) ?? new Set<string>();
    claims.add(JSON.stringify([a.decision, a.cause, a.confidence, a.progress, a.basis]));
    judgements.set(a.observation, claims);
  }
  const received = (a: Attribution) => seen.get(a.observation)?.day ?? 0;
  const ordered = [...trial.attributions].sort(
    (a, b) =>
      received(a) - received(b) || compare(a.observation, b.observation) || compare(a.decision, b.decision),
  );
  const trace = ordered.map((a): Lesson => {
    const o = seen.get(a.observation),
      d = acts.get(a.decision);
    const row: Lesson = {
      decision: a.decision,
      observation: a.observation,
      day: 0,
      reason: "unavailable",
      delta: 0,
    };
    if (o && a.decision === "" && a.confidence === 0)
      return { ...row, reason: "unclear", actor: o.actor, day: o.day, witnessed: o.text, confidence: 0 };
    if (!o || !d || !eligible.get(o.id)!.has(d.id)) return row;
    Object.assign(row, {
      actor: d.actor,
      day: o.day,
      situation: d.situation,
      action: d.action,
      decisionDay: d.day,
      witnessed: o.text,
    });
    const prior = options(d)[d.action];
    if (!priors.has(context(d)) || prior === undefined || !actions.includes(d.action))
      return { ...row, reason: "infeasible" };
    if (judgements.get(o.id)!.size !== 1) return { ...row, reason: "ambiguous" };
    if (a.basis) row.basis = a.basis;
    if (
      a.basis === "unclear" ||
      (a.basis === "timing" && a.confidence > 0.25) ||
      !Number.isFinite(a.confidence) ||
      a.confidence < 0 ||
      a.confidence > 1
    )
      return { ...row, reason: "unclear" };
    row.confidence = a.confidence;
    if (!valid(a.cause) || !a.confidence) return { ...row, reason: "unclear" };
    row.cause = a.cause;
    const result = appraisal(d.aims, a.progress);
    if (!result) return { ...row, reason: "aims" };
    const key = JSON.stringify([context(d), d.action]);
    const budget = JSON.stringify([key, o.day]);
    const credit = JSON.stringify([d.actor, o.outcome]);
    const before = preferences.get(key) ?? prior;
    Object.assign(row, result, { before, after: before });
    if (credited.has(credit)) return { ...row, reason: "duplicate" };
    if (!result.reward) return { ...row, reason: "neutral" };
    const used = spent.get(budget) ?? 0;
    if (used >= 0.05) return { ...row, reason: "limit" };
    const after = movement(before, result.reward, a.confidence, used);
    const delta = round(after - before);
    if (delta) credited.add(credit);
    preferences.set(key, after);
    // Reversing direction also consumes the daily limit.
    spent.set(budget, round(used + Math.abs(delta)));
    return { ...row, reason: delta ? "updated" : "unchanged", delta, after };
  });
  return { trace, choices: probes.map((p) => probe(p, seed, options(p), trace)) };
}
