// One forward-only ledger per fictional history. Scene order is explicit even
// when two events occur on the same story day. Wall time has no role here.
export type History = { project: string; branch: string };
export type Origin = History & { id: string };
export type Moment = Origin & {
  day: number; beat: number; needs: Origin[];
};
type Entry = { at: Origin; from: string; to: string; facts: string[]; kind: string };
type Gate<F> = { speaker: string; channel: string; authority: string; facts: F[] };

export function preflight(history: History, plan: readonly Moment[]) {
  if (!history.project || !history.branch || !plan.length) throw Error("Missing story context");
  const seen = new Set<string>();
  function local(ref: Origin) {
    if (ref.project !== history.project || ref.branch !== history.branch)
      throw Error("Different story history");
  }
  let previous: Moment | undefined;
  for (const scene of plan) {
    local(scene);
    if (!scene.id || seen.has(scene.id) || ![scene.day, scene.beat].every(n => Number.isSafeInteger(n) && n >= 0))
      throw Error("Invalid story moment");
    if (previous && (scene.day < previous.day || (scene.day === previous.day && scene.beat <= previous.beat)))
      throw Error("Unordered story beats");
    for (const ref of scene.needs) {
      local(ref);
      if (!seen.has(ref.id)) throw Error("Missing or future cause: " + ref.id + " -> " + scene.id);
    }
    previous = scene;
    seen.add(scene.id);
  }
}

// Facts are atomic IDs for one version of one finding. They must first be
// witnessed at their declared event. A change of finding needs a new ID.
export function storyTime<F extends string>(
  history: History, moments: readonly Moment[], sources: Record<F, Origin>,
  inside: readonly string[], required: readonly string[],
) {
  const plan = structuredClone(moments), origins = structuredClone(sources);
  preflight(history, plan);
  for (const ref of Object.values<Origin>(origins)) {
    if (!plan.some(m => m.id === ref.id && m.project === ref.project && m.branch === ref.branch))
      throw Error("Unknown fact origin");
  }
  const team = new Set(inside), authorities = new Set(required);
  if (!team.size || !authorities.size) throw Error("Missing disclosure policy");
  const seen = new Map<string, Set<F>>();
  const gates = new Map<string, Set<F>>();
  const entries: Entry[] = [];
  let next = 0;
  function enter(id: string) {
    if (plan[next]?.id !== id) throw Error("Skipped or replayed scene");
    const current = plan[next++];
    const { project, branch } = current;
    const at = { project, branch, id };
    function active() {
      if (plan[next - 1] !== current) throw Error("Expired story view");
    }
    const knows = (actor: string) => {
      active();
      return [...(seen.get(actor) ?? [])];
    };
    const put = (from: string, to: string, facts: F[], kind: string) => {
      const prior = knows(to);
      seen.set(to, new Set([...prior, ...facts]));
      entries.push({ at, from, to, facts: [...facts], kind });
    };
    function witness(actor: string, facts: F[]) {
      active();
      if (!team.has(actor) || facts.some(f => origins[f]?.id !== id)) throw Error("Invalid witness or fact time");
      put(id, actor, facts, "witness");
    }
    function deliver(from: string, to: string, facts: F[]) {
      active();
      if (!team.has(from) || !team.has(to)) throw Error("Private delivery cannot cross boundary");
      if (facts.some(f => !seen.get(from)?.has(f))) throw Error("Sender lacks fact");
      put(from, to, facts, "received");
    }
    const key = (a: string, s: string, ch: string) => JSON.stringify([a, s, ch]);
    // A channel is a single event ID. Authority to speak never supplies facts.
    function authorize(g: Gate<F>) {
      active();
      const { authority, speaker, channel, facts } = g;
      if (!authorities.has(authority) || !team.has(speaker) ||
          !plan.slice(next).some(m => m.id === channel) ||
          facts.some(f => !seen.get(speaker)?.has(f))) throw Error("Invalid clearance");
      gates.set(key(authority, speaker, channel), new Set<F>(facts));
      entries.push({ at, from: authority, to: speaker, facts: [...facts], kind: "clearance/" + channel });
    }
    function permitted(actor: string) {
      return knows(actor).filter(f => [...authorities].every(a => gates.get(key(a, actor, id))?.has(f)));
    }
    function publish(actor: string, recipients: string[], facts: F[]) {
      active();
      const allowed = permitted(actor);
      if (!team.has(actor) || facts.some(f => !allowed.includes(f))) throw Error("Uncleared disclosure");
      for (const recipient of recipients) put(actor, recipient, facts, "public");
    }
    return { knows, witness, deliver, authorize, permitted, publish };
  }
  function audit() {
    if (next !== plan.length) throw Error("Incomplete history");
    return structuredClone({ plan, entries });
  }
  return { enter, audit };
}
