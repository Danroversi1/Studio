// Post hoc only. A reply in an added scene cannot be compared to an
// unperformed control reply. Hold that history fixed and test local influence.
// Nothing from this module is imported by the registered experiment.
import { isDeepStrictEqual as same } from "node:util";
import { playRoutes, scope, type Arm, type Choice, type World } from "./route-play";

const decisive = (c: Choice) => c.ranked[0].score - c.ranked[1].score > 1e-8;

export function extraReplies(w: World, off: Arm) {
  const on = playRoutes(w, true);
  return on.choices.flatMap((c, index) => {
    const { id, day, role, move, kind } = c.act;
    if (role !== "responder" || !c.visible || !c.eligible || !decisive(c) ||
        off.acts.some(a => a.id === id)) return [];
    const prefix = (r: Arm) => r.choices.slice(0, index).map(x => [x.act, x.visible]);
    const matched = (r: Arm) => {
      const x = r.choices[index];
      return x?.act.id === id && x.visible && x.incoming === c.incoming &&
        same(c.before, x.before) && same(c.evidence, x.evidence) && same(prefix(r), prefix(on));
    };
    const local = playRoutes(w, true, { ignoreAt: id });
    if (!matched(local)) return [];
    const base = local.choices[index];
    if (!decisive(base) || base.act.move === move) return [];
    const relevant = (r: Arm) => r.credits.filter(t => t.day < day && scope(t.source) === scope(c.act));
    const credits = relevant(on);
    const pivotal = credits.filter(t => {
      if (!t.delta) return false;
      const minus = playRoutes(w, true, { omitSource: t.source.id });
      return matched(minus) && same(minus.choices[index].act, base.act) &&
        same(relevant(minus), credits.map(x => x === t ? { ...x, delta: 0, omitted: true } : x));
    });
    return pivotal.length ? [{ kind, day, from: base.act.move, to: move,
      observations: pivotal.map(t => ({ day: t.day, signal: t.signal })) }] : [];
  });
}
