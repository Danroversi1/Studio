import { asImpression, type Impression, type JudgedWait } from "./silence-reading";
import { viewBefore, type ExchangeHistory } from "./exchange-memory";
import type { Observed } from "./aftermath";
import type { Pressure, Run, Seed } from "./types";

type Concern = { title: string; kind: Pressure["kind"]; intensity: number };
export type SelfModel = {
  restStress: number;
  restHappiness: number;
  recoveryPercent: number;
  breakingPoint: number;
  currentStress: number;
  currentHappiness: number;
  silence?: { before: number; rise: number; waitingDays: number };
  correspondent: {
    name: string;
    trust: number | null;
    respect: number | null;
    history?: ExchangeHistory;
  } | null;
  activeConcern: Concern | null;
  otherActiveConcerns: Concern[];
};

// Only the observer's own state on the date of the observation. A later
// change of focus cannot replace the concern that prompted this exchange.
export function selfModel(seed: Seed, path: Run, event: Observed): SelfModel {
  const { receipt, action } = event;
  const { actor, day } = receipt;
  const { step, fact } = action;
  const person = seed.actors.find((a) => a.id === actor);
  const concern = person?.concerns.find((c) => c.id === fact.concern);
  const today = path.steps.filter((s) => s.actor === actor && s.day === day);
  if (
    !person ||
    !concern ||
    today.length !== 1 ||
    !Number.isFinite(today[0].stress) ||
    !Number.isFinite(today[0].happiness) ||
    step.actor !== actor ||
    fact.actor !== actor ||
    step.day !== receipt.actionDay ||
    step.day < seed.day ||
    step.day >= day ||
    action.request !== receipt.request ||
    (step.dispatch ?? step.answer)?.request !== receipt.request
  )
    throw Error("Missing observer context");

  // A list of possible contacts says nothing about whom the person wrote
  // to. A reader can already identify the sender even if they never reply.
  const { dispatch, answer } = step;
  const partner =
    dispatch?.kind === "share" || dispatch?.kind === "challenge" ? dispatch.recipient : answer?.sender;
  let correspondent: SelfModel["correspondent"] = null;
  if (partner) {
    const other = seed.actors.find((a) => a.id === partner);
    if (!other || partner === actor) throw Error("Missing correspondent");
    const view = person.views.find((v) => v.partner === partner);
    const prior = seed.relationshipLearning && viewBefore(path, actor, partner, day);
    if (prior) {
      const { trust, respect, waiting, late, prompt, pressure } = prior.view;
      correspondent = { name: other.name, trust, respect, history: { waiting, late, prompt, pressure } };
    } else correspondent = { name: other.name, trust: view?.trust ?? null, respect: view?.respect ?? null };
  }
  // Use the same linear fade as the rehearsal engine. Keep the original
  // concern separate even when another concern has become more intense.
  let activeConcern: Concern | null = null;
  const otherActiveConcerns: Concern[] = [];
  for (const c of person.concerns) {
    const intensity = c.intensity - (day - seed.day) * c.fade;
    if (!(intensity > 0)) continue;
    const label = c.title
      .replace(/https?:\/\/\S+/gi, " ")
      .replace(/[\p{Cc}\p{Cf}<>]/gu, " ")
      .replace(/\s+/g, " ")
      .trim();
    const title = Array.from(label).slice(0, 160).join("");
    const item = { title, kind: c.kind, intensity };
    if (c.id === fact.concern) activeConcern = item;
    else otherActiveConcerns.push(item);
  }
  const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  otherActiveConcerns.sort(
    (a, b) => b.intensity - a.intensity || compare(a.title, b.title) || compare(a.kind, b.kind),
  );
  const { stress, happiness, silence } = today[0];
  if (silence && ![silence.before, silence.rise, silence.waitingDays].every(Number.isFinite))
    throw Error("Missing observer context");
  return {
    restStress: person.restStress,
    restHappiness: person.restHappiness,
    recoveryPercent: person.rate,
    breakingPoint: person.threshold,
    currentStress: stress,
    currentHappiness: happiness,
    ...(receipt.kind === "silence" &&
      silence && {
        silence: { before: silence.before, rise: silence.rise, waitingDays: receipt.day - receipt.actionDay },
      }),
    correspondent,
    activeConcern,
    otherActiveConcerns,
  };
}

export function personalEvidence(seed: Seed, path: Run, event: Observed) {
  const {
    receipt,
    action: { step, fact, request },
  } = event;
  const { actor, day } = step;
  const act = step.dispatch ?? step.answer;
  const person = seed.actors.find((a) => a.id === actor);
  const concern = person?.concerns.find((c) => c.id === fact.concern);
  const seen = path.steps.find((s) => s.actor === actor && s.day === fact.day);
  const known = step.dispatch
    ? seen?.labReplies?.find((x) => x.request === request)
    : seen?.inbox?.find((x) => x.request === request);
  if (!act || !known || !concern || actor !== receipt.actor || day >= receipt.day || fact.day >= day)
    throw Error("Missing personal evidence");
  // An approved concern and its resolution test describe one objective.
  // Keep the commitment in that wording, without counting it twice.
  const wording = [concern.title, concern.test, concern.commitment].filter(Boolean).join(" ");
  if (!wording.trim()) throw Error("No dated objective");
  return { act, known, wording };
}

// Private replay binding. An anxious day-one observation and a calm
// day-three observation about the same send share a receipt ID.
export function bindWait(seed: Seed, path: Run, event: Observed, impression: Impression): JudgedWait {
  const { receipt, action } = event;
  const self = selfModel(seed, path, event);
  const { act, known, wording } = personalEvidence(seed, path, event);
  if (receipt.kind !== "silence" || !self.correspondent || !self.silence)
    throw Error("Missing silence context");
  const context = JSON.stringify([
    receipt,
    act.text,
    action.pick.action,
    action.fact,
    known.text,
    wording,
    self,
  ]);
  return { receipt: receipt.id, context, impression: asImpression(impression) };
}
