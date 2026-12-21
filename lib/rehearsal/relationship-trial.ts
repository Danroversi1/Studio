// Private offline experiment only. Reuse a verified prior run. Never take a
// proposed ending, preferred recipient or lab result from the input.
import { createHash } from "node:crypto";
import { enact } from "./aftermath";
import { selectContact, witnesses } from "./contacts";
import { rankExchange } from "./decision";
import { viewBefore } from "./exchange-memory";
import { replayExchange, reviewedExchange, type ExchangeInput } from "./exchange-trial";
import { probe } from "./learning";
import { rehearsalRetests, retestCalendar, witnessedRequests } from "./retest-schedule";
import { pairedEdition } from "./retests";
import type { Seed, Step, Run } from "./types";

type Parent = ExchangeInput & { comparison: ReturnType<typeof replayExchange> };
type Walk = ReturnType<typeof enact>;
const hash = (x: unknown) => createHash("sha256").update(JSON.stringify(x)).digest("hex");
const edition = (i: number) => "fiction:trial-06:monitoring:" + i;
const cutoff = 22;

// Add exactly one comparable report to the original readers' dated
// exposures. Copy no story question, prior lab result or emotional points.
export function comparableReport(
  seed: Seed,
  original: string,
  i: number,
  mode: "ordinary" | "paired" = "ordinary",
): Seed {
  if (!Number.isInteger(i) || i < 0 || i > 9) throw Error("Invalid edition");
  const id = mode === "paired" ? pairedEdition(i) : edition(i);
  const copy = structuredClone(seed);
  const seen = new Set<string>();
  for (const e of seed.exposures)
    for (const c of e.cues) {
      if (c.id === id || c.subject === id) throw Error("Existing edition");
      if (c.id !== original) continue;
      const slots = copy.exposures.filter((s) => s.actor === e.actor && s.day === e.day + 20);
      const day = new Date(c.date + "T00:00:00Z");
      day.setUTCDate(day.getUTCDate() + 20);
      const date = day.toISOString().slice(0, 10);
      const slot = slots[0];
      if (
        seen.has(e.actor) ||
        c.type !== "Report" ||
        !c.angle ||
        !e.through ||
        c.date > e.through ||
        slots.length !== 1 ||
        !slot.through ||
        slot.through > seed.today ||
        slot.through < date
      )
        throw Error("Missing dated exposure");
      seen.add(e.actor);
      slot.cues.push({
        id,
        subject: id,
        title: "Fictional follow-up · A new prompt for a matched monitoring test",
        date,
        reason: "Simulated second opportunity. The result is unknown.",
        type: "Report",
        angle: c.angle,
        concern: c.concern,
        effect: c.effect,
        stress: 0,
        happiness: 0,
      });
    }
  if (!seen.size) throw Error("Missing original report");
  return copy;
}

// Compare visible acts for the entire cast. A private rationale or a
// remembered wait by itself is not an act. Keep private acts like audits.
function acts(path: Run, before = Infinity) {
  return path.steps
    .filter((s) => s.day < before)
    .map((s) => [
      s.day,
      s.actor,
      s.goal?.concern,
      s.goal?.tactic,
      s.dispatch?.kind,
      s.dispatch?.recipient,
      s.dispatch?.request,
      s.answer?.kind,
      s.answer?.request,
      ...(s.answer?.update?.send ? ["ack"] : []),
      s.nextMove?.text,
      s.nextMove?.recipient,
      s.inbox,
      s.notices,
      s.feedback,
    ]);
}

const mood = (s: Step) => [s.stress, s.happiness, s.waitingStrain ?? 0];
function current(path: Run, actor: string, day: number) {
  const step = path.steps.find((s) => s.actor === actor && s.day === day);
  if (!step) throw Error("Missing day");
  return step;
}

function summary(walk: Walk) {
  const { path } = walk;
  return {
    actionsHash: hash(acts(path)),
    pathHash: hash(path),
    history: path.steps.flatMap((s) => (s.viewChanges ?? []).map((c) => ({ actor: s.actor, ...c }))),
    events: path.steps
      .filter(
        (s) =>
          s.dispatch ||
          s.inbox ||
          s.notices ||
          s.answer ||
          s.silence ||
          s.feedback ||
          s.nextMove ||
          s.labReplies,
      )
      .map((s) => ({
        actor: s.actor,
        day: s.day,
        stress: s.stress,
        happiness: s.happiness,
        dispatch: s.dispatch,
        answer: s.answer,
        lab: s.labReplies,
        inbox: s.inbox,
        notices: s.notices,
        feedback: s.feedback,
        silence: s.silence,
        next: s.nextMove,
        choice: walk.actions.find((a) => a.step === s)?.pick,
      })),
  };
}

// Hold the original evidence, feasible options, preference values and
// exploration draw fixed. Only consult closed history through the cutoff.
// This calculation is never attached to the rehearsal as a new act.
function reoffer(seed: Seed, walk: Walk, actor: string, request: string) {
  const frozen = seed.experience?.probe;
  const { path } = walk;
  const act = walk.actions.find(
    (a) => a.step.actor === actor && a.request === request && a.step.dispatch?.recipient,
  );
  const original = witnessedRequests(seed, path).find((r) => r.id === request);
  const recovered = current(path, actor, cutoff);
  if (
    !act ||
    !original ||
    !frozen ||
    act.fact.id !== frozen.fact ||
    act.step.day !== frozen.day ||
    act.step.mistake ||
    recovered.waitingStrain ||
    hash(mood(act.step)) !== hash(mood(recovered))
  )
    throw Error("Unmatched diagnostic");
  const person = seed.actors.find((p) => p.id === actor)!;
  const day = cutoff + 1;
  const contact = selectContact(
    path,
    original,
    person,
    retestCalendar(seed),
    seed.relationshipLearning ? day : undefined,
  );
  if (!contact || contact.cautious) throw Error("Changed diagnostic options");
  const { pick } = act;
  const choice = probe(
    { ...frozen, actor, situation: pick.situation, recipient: contact.id },
    pick.seed,
    pick.values,
    [],
  );
  if (choice.on !== pick.action) throw Error("Unmatched draw");
  const change = seed.relationshipLearning ? viewBefore(path, actor, contact.id, day) : undefined;
  const { ranked, context } = rankExchange(choice, person, { ...recovered, day }, change, pick.route);
  const outward = ranked.on === "confront" || (ranked.on === "verify" && pick.route === "outside");
  return {
    mood: mood(recovered),
    values: pick.values,
    draw: choice.draw,
    recipient: outward ? contact.id : null,
    action: ranked.on,
    temporary: ranked.after,
    context,
    why: contact.why,
  };
}

export function opportunity(
  seed: Seed,
  walk: Walk,
  actor: string,
  id: string,
  control?: { paired: number; original: string },
) {
  const { path } = walk;
  const lab = rehearsalRetests(seed, path, control?.paired).find(
    (c) => c.subject === id && c.requests.some((r) => r.actor === actor),
  );
  const status = lab?.status ?? "no request";
  if (!lab || !(status === "consistent" || status === "different")) return { status, reason: status };
  const req = lab.requests.find((r) => r.actor === actor)!;
  const receipt = lab.deliveries.find((d) => d.request === req.id);
  if (!receipt) return { status, reason: "no delivery" };
  const act = walk.actions.find((a) => a.fact.actor === actor && a.request === req.id && a.step.dispatch);
  if (!act) return { status, reason: "no decision by month end" };
  const { step, pick } = act;
  const { candidates, asked } = witnesses(path, req);
  if (!candidates.size || pick.route !== "outside")
    return { status, reason: "no independent check available" };
  const first = walk.actions.find(
    (a) =>
      a.fact.actor === actor && a.step.dispatch?.recipient && (!control || a.request === control.original),
  );
  if (!first || step.day <= cutoff || step.waitingStrain || hash(mood(first.step)) !== hash(mood(step)))
    return { status, reason: "unrecovered or different mood" };
  const dispatch = step.dispatch!;
  if (
    control &&
    (pairedEdition(control.paired) !== id ||
      receipt.day <= cutoff ||
      !current(path, actor, receipt.day).labReplies?.some(
        (r) => r.request === req.id && r.text === receipt.text,
      ))
  )
    return { status, reason: "unmatched lab receipt" };
  const draw =
    control &&
    probe(
      {
        id: JSON.stringify(["follow-up", actor, pick.situation, step.day]),
        actor,
        day: step.day,
        fact: act.fact.id,
        situation: pick.situation,
      },
      pick.seed,
      pick.values,
      [],
    );
  const conditions = [
    lab,
    receipt,
    step.day,
    mood(step),
    step.goal?.concern,
    step.goal?.sharing,
    step.goal?.test,
    [...candidates].sort(),
    [...asked].sort(),
    pick.seed,
    pick.situation,
    pick.values,
  ];
  const match = hash([
    ...conditions,
    acts(path, step.day),
    ...(draw ? [pick.route, draw.draw, draw.tieOrder, path.scenes.filter((s) => s.day < step.day)] : []),
  ]);
  return {
    status,
    match,
    day: step.day,
    kind: dispatch.kind,
    recipient: dispatch.recipient ?? null,
    delivered: path.steps.find((s) => s.inbox?.some((m) => m.request === req.id))?.day ?? null,
    response: path.steps.find((s) => s.answer?.request === req.id)?.answer?.kind ?? null,
    context: pick.context,
    ...(draw && {
      pairedDecision: {
        // For the delivery control only, compare the actual opportunity
        // while allowing the earlier messages to differ.
        conditions: hash([...conditions, pick.route, draw.draw, draw.tieOrder]),
        draw: draw.draw,
        explore: draw.explore,
        request: req.id,
        witnesses: candidates.size,
        received: receipt.day,
        responseDay: path.steps.find((s) => s.answer?.request === req.id)?.day ?? null,
      },
    }),
  };
}

export function relationshipTrial(parent: Parent) {
  if (hash(replayExchange(parent)) !== hash(parent.comparison)) throw Error("Prior exchange changed");
  const { seed, experience, actor, request, opportunity: opening } = reviewedExchange(parent);
  if (seed.day !== 1 || seed.afterSend || seed.mistakeSeed || seed.relationshipLearning !== undefined)
    throw Error("Expected original month");
  const person = seed.actors.find((p) => p.id === actor)!;
  const fixed = { ...seed, experience, emotionalFeedback: true };
  const controls = [false, true].map((pressure) => {
    const anchor: Seed = pressure
      ? { ...fixed, afterSend: { actor, request, day: opening.day, stress: person.threshold - 1 } }
      : fixed;
    const base = { ...anchor, relationshipLearning: false };
    const off = enact(base);
    const active = { ...anchor, relationshipLearning: true };
    const on = enact(active);
    const bench = { off: reoffer(base, off, actor, request), on: reoffer(active, on, actor, request) };
    const variants = Array.from({ length: 10 }, (_, i) => {
      const scenario = comparableReport(anchor, experience.subject, i);
      const a = enact({ ...scenario, relationshipLearning: false }),
        b = enact({ ...scenario, relationshipLearning: true });
      for (const [actual, expected] of [
        [a, off],
        [b, on],
      ]) {
        const prefix = (w: Walk) => w.path.steps.filter((s) => s.day <= 20);
        if (hash(prefix(actual)) !== hash(prefix(expected))) throw Error("Earlier days changed");
      }
      const id = edition(i);
      const x = opportunity(scenario, a, actor, id),
        y = opportunity(scenario, b, actor, id);
      const verdict =
        !("match" in x) || !("match" in y) || !x.match || x.match !== y.match
          ? "inconclusive"
          : x.kind !== y.kind
            ? y.kind === "wait"
              ? "wait"
              : "changed action"
            : x.recipient !== y.recipient
              ? "changed recipient"
              : "unchanged";
      return { id, verdict, off: x, on: y, without: summary(a), with: summary(b) };
    });
    return {
      pressure,
      intervention: anchor.afterSend,
      original: { off: summary(off), on: summary(on) },
      bench,
      variants,
    };
  });
  return {
    protocol: "relationship-trial-v1",
    parentHash: hash(parent),
    actor,
    cast: seed.actors.length,
    cutoff,
    controls,
  };
}
