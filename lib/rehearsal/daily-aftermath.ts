// Daily v2 mirror of aftermath.ts. Historical source is pinned by the offline benchmarks.
import type { decisionBook, DecisionAudit, DecisionFact, ExchangeUpdate, Pick } from "./decision";
import { alertness, answered, waitingStress, type WaitingAlert } from "./silence";
import { apologyChoices, type ApologyDecision } from "./apology";
import { recordDemand, repairSample } from "./demand";
import { recordExchanges } from "./exchange-memory";
import { selfModel, bindWait } from "./self-model";
import { estimateWait, type JudgedWait, type WaitReading } from "./silence-reading";
import { followRetests } from "./daily-exchange";
import { exchangeReceipts, type ExchangeReceipt } from "./receipts";
import type { Experiment, Run, Seed, Step } from "./types";

type RecordedAction = { step: Step; fact: DecisionFact; request: string; pick: Pick };
export type Observed = { receipt: ExchangeReceipt; action: RecordedAction; concurrent: boolean };
type Options = {
  playAppointment?: (path: Run, steps: Step[]) => void;
  audit?: DecisionAudit;
  updates?: import("./acknowledgment").UpdateExperiment;
  paired?: number; // Offline reserved second comparison only.
  recordEncounter?: import("./encounter-readings").RecordEncounter;
  elapsedDays?: number;
  extension?: number; // Optional offline 50-day study and third comparison.
  experiment?: Experiment | Experiment[];
  includeBackfill?: boolean;
  learning?: boolean;
  omit?: string;
  undelivered?: string;
  without?: string;
  reading?: ExchangeUpdate;
  readings?: ExchangeUpdate[];
  judgedWaits?: JudgedWait[];
};
type Book = ReturnType<typeof decisionBook>;
export type ExchangeLog = ReturnType<typeof journal>;

// The sender knows what they sent, even if the letter never arrives.
// Only a comparison explicitly linked to this request counts.
export function suppliesExample({ receipt, action }: Observed, step: Step) {
  return (
    receipt.kind === "ask" &&
    step.actor === receipt.actor &&
    step.day > receipt.day &&
    step.dispatch?.inReplyTo === receipt.request &&
    step.dispatch.recipient === action.step.dispatch?.recipient
  );
}

// No inferred reply from a hold. The original thread supports one more
// voluntary action. A late answer may supersede an outstanding reminder.
function journal(seed: Seed, options: Options) {
  const pressure = seed.emotionalFeedback === true ? waitingStress(seed) : undefined;
  const response = typeof options.updates === "object" ? options.updates.response : undefined;
  const gradedRepair = response && repairSample(response);
  const control = gradedRepair && response?.followUpControl;
  const addressPressure = gradedRepair && response?.apologyPriorities && seed.experience
    ? apologyChoices(seed.experience, response.apologyPriorities)
    : undefined;
  const apologies: ApologyDecision[] | undefined = addressPressure ? [] : undefined;
  const names = new Map(seed.actors.map((a) => [a.id, a.name]));
  const actions: RecordedAction[] = [],
    observations: Observed[] = [],
    pending: Observed[] = [];
  const mail = new Map<string, NonNullable<Step["notices"]>>();
  const key = (actor: string, day: number) => JSON.stringify([actor, day]);
  const used = new Set<Step>();
  if (options.reading && options.readings) throw Error("Ambiguous exchange history");
  const updates = options.readings ?? (options.reading ? [options.reading] : []);
  const applied: ExchangeUpdate[] = [];
  const waits =
    seed.interpretSilence && seed.relationshipLearning && pressure
      ? new Map<string, WaitReading>()
      : undefined;
  const judged = options.judgedWaits ?? [];
  let consumed = 0;

  function record(step: Step, fact: DecisionFact, request: string, pick: Pick) {
    actions.push({ step, fact, request, pick });
  }
  function deliver(steps: Step[], day: number) {
    for (const step of steps) {
      const messages = mail.get(key(step.actor, day));
      if (messages) step.notices = messages;
    }
  }
  function reconsider(path: Run, step: Step, event: Observed, book: Book) {
    const { receipt, action } = event;
    const { request, fact, pick } = action;
    const partner = action.step.dispatch?.recipient ?? action.step.answer?.sender;
    if (!partner) throw Error("No earlier correspondent");
    const actor = names.get(step.actor),
      reader = names.get(partner);
    const asked = receipt.kind === "ask";
    // Checking the records for an extra example is a private task. A lesson
    // about getting an independent check must not penalize this option.
    const urgency = receipt.kind === "silence" ? pressure?.urgency(step) : undefined;
    const choice = book.decide(path, step, fact, partner, pick.route === "reader", !asked, true, urgency);
    let why = choice.why;
    let text: string;
    let recipient: string | undefined;
    if (choice.action === "wait") {
      text = actor + " leaves the exchange open without writing again.";
    } else if (asked && choice.action === "verify") {
      text = actor + " checks the records for a second example to send " + reader + ".";
    } else {
      recipient = partner;
      if (asked) text = actor + " asks " + reader + " to assess the first comparison on its own.";
      else if (choice.action === "confront")
        text = actor + " presses " + reader + " for a clear answer today.";
      else if (action.step.answer) text = actor + " follows up with " + reader + " about the second example.";
      else if (action.step.dispatch?.kind === "challenge")
        text = actor + " asks " + reader + " whether they reviewed the comparison.";
      else text = actor + " asks " + reader + " whether the independent check is still possible.";
      const demand = seed.relationshipLearning !== undefined && !asked && choice.action === "confront";
      const gentle = !!response && !asked && choice.action !== "confront" && action.step.dispatch?.kind === "share";
      const sender = addressPressure && seed.actors.find(p => p.id === step.actor);
      const attempt = (demand || gentle) && addressPressure && sender
        ? addressPressure({
            actor: step.actor, partner, request, kind: demand ? "demand" : "gentle",
            concern: fact.concern, subject: fact.subject, dispatched: action.step.day, sent: step.day,
            alert: alertness(sender, step.silence?.before ?? step.stress, step.happiness),
          })
        : undefined;
      const ordinary = text;
      const apologyFor = attempt?.apologize ? attempt.earlier : undefined;
      if (apologyFor)
        text = actor + " apologizes for pressing for an immediate answer on Day " + apologyFor.sent + ". " + text;
      if (attempt) {
        apologies?.push(attempt);
        const wording = attempt.apologize ? "apologize" : "stick to the question";
        const reason = attempt.explore ? " through seeded exploration." : " based on their commitments and strain.";
        why += " After pressing for an answer on Day " + attempt.earlier.sent +
          ", the sender chose to " + wording + reason;
      }

      // Change only what arrives. The sender retains the same decision
      // and gets no indication of the control or the reader's response.
      const omit = control?.actor === step.actor && control.request === request ? control.omit : undefined;
      if (omit !== "letter") {
        const address = key(partner, step.day + 1);
        const bag = mail.get(address) ?? [];
        bag.push({
          from: step.actor,
          request,
          sent: step.day,
          text: omit === "apology" ? ordinary : text,
          ...(gentle && { gentle: true }),
          ...(demand && { demand: true }),
          ...(apologyFor && omit !== "apology" && { apologyFor }),
        });
        mail.set(address, bag);
      }
    }
    step.nextMove = { receipt: receipt.id, request, text, recipient, why };
  }
  function close(path: Run, steps: Step[], day: number, book: Book) {
    const alerts = new Map<Step, WaitingAlert[]>();
    for (const receipt of exchangeReceipts(path, names, day, pressure?.window)) {
      if (receipt.id === options.without) continue;
      const action = actions.find(
        (a) =>
          a.step.actor === receipt.actor && a.step.day === receipt.actionDay && a.request === receipt.request,
      );
      if (!action) throw Error("Unwitnessed exchange");
      const step = steps.find((s) => s.actor === receipt.actor)!;
      (step.observations ??= []).push(receipt);
      const latest = book.atReceipt(path, action.fact, action.pick, day);
      const event = {
        action: { ...action, pick: { ...action.pick, values: latest.values } },
        receipt,
        concurrent: latest.concurrent,
      };
      observations.push(event);
      if (pressure && receipt.kind === "silence") {
        const group = alerts.get(step) ?? [];
        group.push({ receipt, step: action.step, concern: action.fact.concern });
        alerts.set(step, group);
      }
      // Consume only a validated chronological prefix. A changed path must
      // never pick up an old lesson by day or actor alone.
      const update = updates[applied.length];
      if (update?.lesson.observation === receipt.id) {
        const { lesson, concern, route } = update;
        if (
          latest.concurrent ||
          lesson.reason !== "updated" ||
          lesson.decisionDay !== action.step.day ||
          lesson.decision !==
            JSON.stringify(["exchange-action", receipt.actor, receipt.request, receipt.actionDay]) ||
          lesson.day !== day ||
          lesson.actor !== receipt.actor ||
          lesson.action !== action.pick.action ||
          lesson.situation !== action.pick.situation ||
          lesson.witnessed !== receipt.text ||
          concern !== action.fact.concern ||
          route !== action.pick.route
        )
          throw Error("Changed exchange");
        applied.push({ concern, route, lesson: book.remember(update) });
      }
      if (receipt.kind === "ask" || receipt.kind === "silence") {
        const old = pending.findIndex((e) => e.action.step === action.step);
        if (old >= 0) pending.splice(old, 1);
        if (!used.has(action.step)) pending.push(event);
      }
    }
    if (pressure || seed.relationshipLearning !== undefined || options.updates) {
      for (const [step, events] of alerts) pressure?.notice(step, events);
      // Freeze the interpretation at the first alert. A prompt reply can
      // still prevent this from ever entering the relationship ledger.
      if (waits) {
        for (const event of observations) {
          const { receipt } = event;
          if (receipt.day !== day || receipt.kind !== "silence") continue;
          const item = judged[consumed];
          if (item?.receipt === receipt.id) {
            const saved = bindWait(seed, path, event, item.impression);
            if (saved.context !== item.context) throw Error("Changed silence context");
            waits.set(receipt.id, { day, source: "judge", impression: saved.impression });
            consumed++;
          } else
            waits.set(receipt.id, {
              day,
              source: "local",
              impression: estimateWait(selfModel(seed, path, event)),
            });
        }
      }
      // Retire the reader's reminder on receipt, and the sender's task
      // on sending the linked example. Keep all earlier observations.
      for (let i = pending.length - 1; i >= 0; i--) {
        const prior = pending[i];
        if (
          steps.some((s) =>
            prior.receipt.kind === "silence" ? answered(prior.action.step, s) : suppliesExample(prior, s),
          )
        )
          pending.splice(i, 1);
      }
    }
    for (const step of steps) {
      const { actor, goal } = step;
      if (
        !goal ||
        goal.tactic === "pause" ||
        step.crossing ||
        step.cue ||
        step.inbox ||
        step.feedback ||
        step.labReplies ||
        step.observations ||
        step.notices ||
        step.dispatch ||
        step.answer ||
        path.scenes.some((s) => s.day === day && (s.left === actor || s.right === actor))
      )
        continue;
      const i = pending.findIndex(
        (e) => e.receipt.actor === actor && e.receipt.day < day && goal.concern === e.action.fact.concern,
      );
      if (i < 0) continue;
      const [event] = pending.splice(i, 1);
      used.add(event.action.step);
      reconsider(path, step, event, book);
    }
    if (seed.relationshipLearning) {
      for (const step of steps) {
        const person = seed.actors.find((p) => p.id === step.actor)!;
        recordExchanges(person, path, step, options.without, waits);
        if (response) recordDemand(person, path, step, response);
      }
    }
    options.playAppointment?.(path, steps);
  }
  return {
    record,
    deliver,
    close,
    observations,
    ...(apologies && { apologies }),
    actions,
    applied,
    expected: updates.length,
    checkWaits() {
      if (consumed !== judged.length) throw Error("Missing or out-of-order silence reading");
    },
    beforeDecisions: pressure?.beforeDecisions,
  };
}

// Keep the original exchange replay reproducible. Rehearsal and private
// comparisons both run this chronological extension, with no provider here.
export function enact(seed: Seed, options: Options = {}) {
  const log = journal(seed, options);
  const path = followRetests(seed, options.experiment, options.includeBackfill, {
    audit: options.audit,
    log,
    paired: options.paired,
    extension: options.extension,
    elapsedDays: options.elapsedDays,
    recordEncounter: options.recordEncounter,
    updates: options.updates,
    omit: options.omit,
    undelivered: options.undelivered,
    learning: options.learning,
  });
  if (log.expected !== log.applied.length) throw Error("Missing or out-of-order exchange receipt");
  log.checkWaits();
  return {
    path, observations: log.observations, actions: log.actions, applied: log.applied,
    ...(log.apologies && { apologies: log.apologies }),
  };
}
