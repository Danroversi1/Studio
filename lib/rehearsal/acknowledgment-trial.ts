// Offline only. Compare a voluntary message with the same reader decision
// when that message never arrives. Do not assign missing relationship data.
import { createHash } from "node:crypto";
import { enact } from "./aftermath";
import { reviewedExchange } from "./exchange-trial";
import { pairedFindings, pairedVerdict } from "./paired-findings";
import { comparableReport, opportunity } from "./relationship-trial";
import { pairedEdition } from "./retests";
import type { Run, Seed } from "./types";

const hash = (x: unknown) => createHash("sha256").update(JSON.stringify(x)).digest("hex");
const start = (p: Run, through = 20) =>
  hash([p.steps.filter((s) => s.day <= through), p.scenes.filter((s) => s.day <= through)]);

export function checkBeforeDelivery(delivered: Run, lost: Run) {
  const arrival = delivered.steps.find((s) => s.feedback?.some((f) => f.kind === "ack"));
  const through = arrival ? arrival.day - 1 : Infinity;
  if (start(delivered, through) !== start(lost, through)) throw Error("Choice changed before delivery");
}

// The only permissible extra information in a lost-message run is the
// reader's private decision. All other steps and scenes must match exactly.
function removeDecisions(path: Run) {
  const prior = structuredClone(path);
  for (const step of prior.steps) if (step.answer) delete step.answer.update;
  return prior;
}

export function thread(path: Run, actor: string, request: string) {
  const own = path.steps.filter((s) => s.actor === actor);
  const action = own.find((s) => s.dispatch?.request === request);
  const reply = path.steps.find(
    (s) =>
      s.actor === action?.dispatch?.recipient && s.answer?.request === request && s.answer.sender === actor,
  );
  const message = own.find((s) =>
    s.feedback?.some((f) => f.request === request && f.from === reply?.actor && f.kind === "ack"),
  );
  const follow = own.find((s) => s.nextMove?.request === request);
  const reminder = path.steps.find(
    (s) =>
      s.actor === reply?.actor &&
      s.notices?.some((m) => m.from === actor && m.request === request && m.sent === follow?.day),
  );
  return {
    sent: action?.day ?? null,
    response: reply?.answer?.kind ?? null,
    responseDay: reply?.day ?? null,
    update: reply?.answer?.update ?? null,
    acknowledged: message?.day ?? null,
    totalReliefOnDeliveryDay: message ? (message.relief?.drop ?? 0) : null,
    silence:
      own.find((s) => s.observations?.some((o) => o.request === request && o.kind === "silence"))?.day ??
      null,
    followUp: follow?.day ?? null,
    wroteAgain: follow ? !!follow.nextMove?.recipient : null,
    followUpArrived: reminder?.day ?? null,
    demand: reminder?.notices?.some((m) => m.from === actor && m.request === request && m.demand) ?? false,
    history: own
      .flatMap((s) => s.viewChanges ?? [])
      .filter((c) => c.request === request)
      .map((c) => c.kind),
  };
}

export function acknowledgmentTrial(
  parent: Parameters<typeof pairedFindings>[0],
  frozen: Parameters<typeof pairedFindings>[1],
  recorded: ReturnType<typeof pairedFindings>,
) {
  const paired = pairedFindings(parent, frozen);
  if (hash(paired) !== hash(recorded)) throw Error("Changed paired study");
  const { seed, experience, actor, request } = reviewedExchange(parent);
  const cast = seed.actors.map((p) => p.id);
  const controls = paired.controls.map(({ pressure, variants }, i) => {
    const bases = [false, true].map((relationshipLearning) => {
      const base: Seed = {
        ...seed,
        experience,
        emotionalFeedback: true,
        interpretSilence: true,
        relationshipLearning,
        ...(pressure && { afterSend: frozen.controls[i].intervention }),
      };
      return { base, prefix: start(enact(base, { updates: "voluntary" }).path) };
    });
    const outcomes = variants.map(({ paired: index, arms }) => {
      const items = bases.map(({ base, prefix }, j) => {
        const scenario = comparableReport(base, experience.subject, index, "paired");
        const prior = arms[j];
        const lost = enact(scenario, { paired: index, updates: "lost" });
        if (hash(removeDecisions(lost.path)) !== prior.pathHash) throw Error("Loss control changed");
        const run = enact(scenario, { paired: index, updates: "voluntary" });
        checkBeforeDelivery(run.path, lost.path);
        if (start(run.path) !== prefix) throw Error("Earlier path changed");
        const result = opportunity(scenario, run, actor, pairedEdition(index), {
          paired: index,
          original: request,
        });
        const first = thread(run.path, actor, request);
        const common = { arm: prior.arm, first, pathHash: hash(run.path), lostMatches: true };
        if (!("match" in result) || !result.pairedDecision)
          return {
            result,
            record: { ...common, reason: result.reason ?? "Unavailable second decision" },
          };
        const { pairedDecision: pick } = result;
        const recipient = result.recipient ? cast.indexOf(result.recipient) : null;
        const without = opportunity(scenario, lost, actor, pairedEdition(index), {
          paired: index,
          original: request,
        });
        const comparable =
          "draw" in prior && "match" in without && without.pairedDecision?.conditions === pick.conditions;
        const second = thread(run.path, actor, pick.request);
        return {
          result,
          record: {
            ...common,
            recipient,
            kind: result.kind,
            second,
            priorRecipient: "recipient" in prior ? prior.recipient : null,
            vsLost: comparable
              ? prior.kind !== result.kind
                ? "changed action"
                : prior.recipient !== recipient
                  ? "changed recipient"
                  : "unchanged"
              : "inconclusive",
          },
        };
      });
      return {
        index,
        verdict: pairedVerdict(items[0].result, items[1].result),
        arms: items.map((x) => x.record),
      };
    });
    return { pressure, outcomes };
  });
  return { protocol: "voluntary-acknowledgment-v1", previous: hash(paired), controls };
}
