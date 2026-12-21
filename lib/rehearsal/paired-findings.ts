// Separate from the frozen protocol. No provider or data store. Minimize
// output to ordinal contacts, observed outcomes and audit fingerprints.
import { createHash } from "node:crypto";
import { enact } from "./aftermath";
import { reviewedExchange } from "./exchange-trial";
import { responseWeight } from "./exchange-memory";
import { comparableReport, opportunity, relationshipTrial } from "./relationship-trial";
import { pairedEdition } from "./retests";
import { bindWait } from "./self-model";
import type { Run, Seed } from "./types";

type Parent = Parameters<typeof relationshipTrial>[0];
const hash = (x: unknown) => createHash("sha256").update(JSON.stringify(x)).digest("hex");
const prefix = (p: Run) => hash([p.steps.filter((s) => s.day <= 20), p.scenes.filter((s) => s.day <= 20)]);
type Opportunity = ReturnType<typeof opportunity>;

// Audit the rest of this thread from the sender's side. A recipient
// putting work on hold is absent from the sender's record.
function later(path: Run, actor: string, request: string) {
  const own = path.steps.filter((s) => s.actor === actor);
  const move = own.find((s) => s.nextMove?.request === request);
  return {
    answerVisible: own.find((s) => s.feedback?.some((m) => m.request === request))?.day ?? null,
    silence:
      own.find((s) => s.observations?.some((o) => o.kind === "silence" && o.request === request))?.day ??
      null,
    nextDay: move?.day ?? null,
    wroteAgain: move ? !!move.nextMove?.recipient : null,
  };
}

export function pairedVerdict(a: Opportunity, b: Opportunity) {
  if (!("match" in a) || !("match" in b) || !a.match || a.match !== b.match) return "inconclusive";
  if (a.kind !== b.kind) return b.kind === "wait" ? "wait" : "changed action";
  if (a.recipient && b.recipient && a.recipient !== b.recipient) return "changed recipient";
  if (a.recipient !== b.recipient) return "changed action";
  return "unchanged";
}

export function pairedFindings(parent: Parent, output: ReturnType<typeof relationshipTrial>) {
  const frozen = relationshipTrial(parent);
  if (hash(frozen) !== hash(output)) throw Error("Different frozen replay");
  const { seed, experience, actor, request, opportunity: opening } = reviewedExchange(parent);
  const sender = seed.actors.find((a) => a.id === actor)!;
  const cast = seed.actors.map((a) => a.id);
  const controls = [false, true].map((pressure) => {
    const anchor: Seed = {
      ...seed,
      experience,
      emotionalFeedback: true,
      interpretSilence: true,
      relationshipLearning: true,
      ...(pressure && { afterSend: { actor, request, day: opening.day, stress: sender.threshold - 1 } }),
    };
    const before = enact(anchor);
    const event = before.observations.find(
      (o) => o.receipt.actor === actor && o.receipt.request === request && o.receipt.kind === "silence",
    );
    if (!event || event.receipt.day > 20) throw Error("No initial wait to isolate");
    const original = event.action.step.dispatch!.recipient!;
    const open = bindWait(anchor, before.path, event, "open");
    const arms = [
      { id: "off", base: { ...anchor, relationshipLearning: false } },
      { id: "on", base: anchor },
      { id: "uniform", base: { ...anchor, interpretSilence: false } },
      // A hypothetical neutral impression, never a real judge reply.
      { id: "open", base: anchor, judgedWaits: [open] },
    ].map((arm) => ({ ...arm, start: prefix(enact(arm.base, { judgedWaits: arm.judgedWaits }).path) }));

    const variants = Array.from({ length: 10 }, (_, paired) => {
      const items = arms.map(({ base, start, judgedWaits, id }) => {
        const scenario = comparableReport(base, experience.subject, paired, "paired");
        const walk = enact(scenario, { paired, judgedWaits });
        if (prefix(walk.path) !== start) throw Error("Pre-exposure path changed");
        const result = opportunity(scenario, walk, actor, pairedEdition(paired), {
          paired,
          original: request,
        });
        const wait = walk.path.steps
          .filter((s) => s.actor === actor && s.day <= 20)
          .flatMap((s) => s.viewChanges ?? [])
          .find((c) => c.request === request && c.kind === "waiting");
        if (!("match" in result))
          return { result, record: { arm: id, ...result, pathHash: hash(walk.path) } };
        const { recipient, pairedDecision, ...decision } = result;
        // Keep controls visible even when the choice cannot be matched.
        const record = {
          arm: id,
          ...decision,
          ...(pairedDecision && {
            draw: pairedDecision.draw,
            explore: pairedDecision.explore,
            candidates: pairedDecision.witnesses,
            received: pairedDecision.received,
            responseDay: pairedDecision.responseDay,
            sender: later(walk.path, actor, pairedDecision.request),
          }),
          recipient: recipient ? cast.indexOf(recipient) : null,
          ...(wait && {
            wait: {
              day: wait.day,
              read: wait.reading?.day,
              impression: wait.reading?.impression ?? "uniform",
              weight: responseWeight(wait.view),
              trust: wait.view.trust,
              respect: wait.view.respect,
            },
          }),
          pathHash: hash(walk.path),
        };
        return { result, record };
      });
      const [off, on, uniform, openControl] = items;
      return {
        paired,
        verdict: pairedVerdict(off.result, on.result),
        vsUniform: pairedVerdict(uniform.result, on.result),
        openVsOff: pairedVerdict(off.result, openControl.result),
        arms: items.map((x) => x.record),
      };
    });
    return { pressure, firstContact: cast.indexOf(original), variants };
  });
  return { protocol: "paired-findings-v1", original: hash(frozen), controls };
}
