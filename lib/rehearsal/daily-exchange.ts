// Daily v2 mirror of exchange.ts. Historical source is pinned by the offline benchmarks.
import type { ExchangeLog } from "./aftermath";
import { chooseUpdate, type UpdateExperiment } from "./acknowledgment";
import { communicationDecision } from "./communication";
import { secondExample } from "./second-example";
import { selectContact } from "./contacts";
import { decisionBook, type DecisionAudit, type DecisionFact } from "./decision";
import { run, type DayFlow } from "./daily-engine";
import { liveChecks } from "./live-checks";
import { retestCalendar, witnessedRequests } from "./retest-schedule";
import { retests, studyDays, type RetestCase, type RetestRequest } from "./retests";
import { sharingFor } from "./sharing";
import type { Dispatch, Experiment, Letter, Run, Seed, Step } from "./types";

type Options = {
  audit?: DecisionAudit;
  updates?: UpdateExperiment;
  paired?: number;
  recordEncounter?: import("./encounter-readings").RecordEncounter;
  elapsedDays?: number;
  extension?: number;
  learning?: boolean;
  log?: ExchangeLog;
  // Offline controls can remove evidence, never prescribe an action or a recipient.
  omit?: string;
  undelivered?: string;
};
type Job = {
  request: RetestRequest;
  fact: DecisionFact;
  status: RetestCase["status"];
};
type Incoming = { letter: Letter; fact: DecisionFact };

function execute(
  job: Job,
  seed: Seed,
  path: Run,
  step: Step,
  book: ReturnType<typeof decisionBook>,
  log?: ExchangeLog,
): Dispatch & { recipientConcern?: string } {
  const { fact } = job;
  const request = job.request.id;
  const person = seed.actors.find((a) => a.id === step.actor)!;
  // Re-rank the original witnesses at the moment of choice. Late mail
  // can change a view while a lab result waits for a free day.
  const contact = selectContact(
    path,
    job.request,
    person,
    retestCalendar(seed),
    seed.relationshipLearning ? step.day : undefined,
  );
  const who = person.name;
  const topic = step.goal ?? person.concerns.find(c => c.id === fact.concern)!;
  const settings = sharingFor(topic.test, topic.sharing);
  const usable = job.status === "consistent" || job.status === "different";
  const cautious =
    contact && (contact.cautious || person.views.some((v) => v.partner === contact.id && v.trust < 50));
  const target =
    usable && settings.shareable === "yes" && contact && !cautious
      ? seed.actors.find((a) => a.id === contact.id)
      : undefined;
  const picked = book.decide(path, step, fact, target?.id, false, !!target && settings.outside);
  log?.record(step, fact, request, picked);
  const { action, why: choice } = picked;
  const why = [
    choice,
    settings.why,
    contact?.why ?? "No eligible contact in the original discussion.",
    cautious && "Low trust closes this route.",
    !usable && "No usable pair.",
  ]
    .filter(Boolean)
    .join(" ");
  if (action === "wait")
    return { request, kind: "wait", text: who + " waits before acting on the reply.", why };
  if (action === "conceal")
    return { request, kind: "withhold", text: who + " deliberately keeps the lab reply private.", why };
  if (target && (action === "confront" || (action === "verify" && settings.outside))) {
    const challenge = action === "confront";
    return {
      request,
      kind: challenge ? "challenge" : "share",
      recipient: target.id,
      recipientConcern: contact!.concern,
      text:
        who +
        " sends " +
        target.name +
        " the comparison and " +
        (challenge ? "challenges the earlier interpretation." : "asks for an independent check."),
      why,
    };
  }
  return {
    request,
    kind: "audit",
    text:
      who +
      (usable
        ? " checks the test conditions privately."
        : " checks what the lab would need for a usable comparison."),
    why,
  };
}

// Forward the observed comparison and the visible ask only. No hidden lab
// state, sender's beliefs, preferences, other witnesses or private wording.
function addressed(job: Job, action: Dispatch, sender: string, reader: string, day: number, concern: string) {
  const challenge = action.kind === "challenge";
  return {
    concern,
    letter: {
      ...(action.inReplyTo && { inReplyTo: action.inReplyTo }),
      request: action.request,
      sender: job.request.actor,
      sent: day,
      text:
        sender +
        " sent " +
        reader +
        " one matched comparison. The answers " +
        (job.status === "consistent" ? "matched" : "differed") +
        " with monitoring visible and hidden. " +
        sender +
        (challenge ? " challenged the earlier interpretation." : " asked for an independent check.") +
        (action.inReplyTo ? " This is another example in response to the earlier request." : ""),
      question: challenge
        ? "Does " + reader + " defend the earlier interpretation or ask " + sender + " to reopen the test?"
        : "Does " +
          reader +
          " put the current work on hold for an independent check or ask " +
          sender +
          " to get a second example first?",
    },
  };
}

// Inbox decisions use the recipient's own experience, never the sender's
// goals, ratings, attribution or knowledge of what the lab actually did.
function respond(
  item: Incoming,
  path: Run,
  step: Step,
  seed: Seed,
  book: ReturnType<typeof decisionBook>,
  log?: ExchangeLog,
): NonNullable<Step["answer"]> {
  const { request, sender } = item.letter;
  const actor = seed.actors.find((a) => a.id === step.actor)!;
  const partner = seed.actors.find((a) => a.id === sender)!;
  const picked = book.decide(path, step, item.fact, sender, true);
  log?.record(step, item.fact, request, picked);
  const { action, why } = picked;
  if (action === "confront")
    return {
      request,
      sender,
      kind: "ask",
      text: actor.name + " asks " + partner.name + " for a second example.",
      why,
    };
  if (action === "verify")
    return {
      request,
      sender,
      kind: "hold",
      text: actor.name + " puts the day's work on hold to check the comparison.",
      why,
    };
  return {
    request,
    sender,
    kind: "continue",
    text: actor.name + " continues the current work without replying.",
    why,
  };
}

// One pass. Finish the day's existing encounters first. Each person can
// perform at most one private follow-up, never on the day they learned of it.
export function followRetests(
  seed: Seed,
  experiment?: Experiment | Experiment[],
  includeBackfill = false,
  options: Options = {},
): Run {
  if (options.audit?.goals && (options.audit.goals.enabled !== (options.learning !== false) ||
      seed.experience || options.updates || options.extension != null || options.paired != null))
    throw Error("Goal review requires an isolated 30-day policy");
  const book = decisionBook(
    seed,
    options.learning !== false,
    options.paired,
    options.extension,
    typeof options.updates === "object" ? options.updates : undefined,
    options.audit,
  );
  const calendar = retestCalendar(seed);
  const checks = liveChecks(seed);
  const requests: RetestRequest[] = [];
  let cases: RetestCase[] = [];
  const waiting: Job[] = [],
    read: Incoming[] = [];
  const outgoing = new Map<string, ReturnType<DayFlow["mail"]>>();
  const feedback = new Map<string, NonNullable<Step["feedback"]>>();
  const key = (actor: string, day: number) => JSON.stringify([actor, day]);
  const last = seed.day + studyDays(options.extension, options.elapsedDays) - 1;
  return run(seed, experiment, includeBackfill, {
    checks,
    extension: options.extension,
    elapsedDays: options.elapsedDays,
    recordEncounter: options.recordEncounter,
    goals: options.audit?.goals,
    mail: (actor, day) => outgoing.get(key(actor, day)) ?? [],
    endDay(day, path) {
      const steps = path.steps.slice(-seed.actors.length);
      const scenes = path.scenes.filter((s) => s.day === day);
      options.log?.deliver(steps, day);
      const today = witnessedRequests(seed, { steps, scenes }, options.extension, options.elapsedDays);
      if (today.length) {
        for (const request of today) checks?.file(request, steps.find(s => s.actor === request.actor)!);
        requests.push(...today);
        cases = retests(calendar, seed.day, requests, options.paired, options.extension, options.elapsedDays);
      }
      for (const record of cases)
        for (const d of record.deliveries) {
          if (d.day !== day || options.omit === d.request) continue;
          const request = record.requests.find((r) => r.id === d.request)!;
          const step = steps.find((s) => s.actor === d.actor)!;
          (step.labReplies ??= []).push({ request: d.request, text: d.text });
          const concern = path.steps.find((s) => s.actor === d.actor && s.day === request.day)!.cue!.concern;
          checks?.receive(step, concern, request, record.status);
          const fact = {
            actor: d.actor,
            concern,
            subject: record.subject,
            id: JSON.stringify(["receipt", d.actor, d.outcome]),
            day,
          };
          book.learn(path, request, fact, record.status);
          waiting.push({
            request,
            fact,
            status: record.status,
          });
        }
      for (const step of steps) {
        const { actor, goal } = step;
        const delivered = feedback.get(key(actor, day));
        if (delivered) step.feedback = delivered;
        options.log?.beforeDecisions?.(step);
        for (const { letter, concern } of outgoing.get(key(actor, day)) ?? []) {
          const subject = requests.find((r) => r.id === letter.request)!.subject;
          const fact = {
            actor,
            concern,
            subject,
            id: JSON.stringify(["letter", actor, letter.request]),
            day,
          };
          book.receive(fact);
          read.push({ letter, fact });
        }
        const review = !goal && checks
          ? waiting.findIndex(j => checks.canReview(step, j.fact.concern, j.request)) : -1;
        if (
          (!goal && review < 0) ||
          goal?.tactic === "pause" ||
          step.crossing ||
          step.cue ||
          step.inbox?.length ||
          step.labReplies?.length ||
          step.feedback ||
          step.notices ||
          scenes.some((s) => s.left === actor || s.right === actor)
        )
          continue;
        const reply = goal ? read.findIndex((i) => i.fact.actor === actor && i.fact.day < day) : -1;
        if (reply >= 0) {
          const [item] = read.splice(reply, 1);
          const answer = respond(item, path, step, seed, book, options.log);
          step.answer = answer;
          // Offline experiment only. A lost message changes delivery, never
          // the reader's choice. No private rationale crosses the boundary.
          const study = options.updates;
          if (study && answer.kind === "hold") {
            const choice =
              typeof study === "object"
                ? communicationDecision(path, step, calendar, study)
                : chooseUpdate(path, step, item.fact.concern);
            if (choice) answer.update = choice;
          }
          const lost =
            study === "lost" || (typeof study === "object" && study.lostRequest === answer.request);
          const acknowledge = answer.update?.send && !lost;
          if ((answer.kind === "ask" || acknowledge) && day < last) {
            const address = key(answer.sender, day + 1);
            const bag = feedback.get(address) ?? [];
            const envelope = { request: answer.request, from: actor, sent: day };
            bag.push(
              acknowledge
                ? { ...envelope, kind: "ack", text: "I’m on it." }
                : { ...envelope, text: answer.text },
            );
            feedback.set(address, bag);
          }
          continue;
        }
        const index = review >= 0 ? review : waiting.findIndex(
          (j) => j.fact.actor === actor && j.fact.day < day && j.fact.concern === goal?.concern,
        );
        if (index < 0) continue;
        const [job] = waiting.splice(index, 1);
        // The recipient's concern is routing metadata. Do not put it on
        // the sender's day or in the letter.
        const { recipientConcern, ...dispatch } = execute(job, seed, path, step, book, options.log);
        step.dispatch = dispatch;
        if (dispatch.recipient && seed.relationshipLearning !== undefined) {
          const id = secondExample(
            path,
            step,
            seed.actors.find((p) => p.id === actor)!,
            dispatch.recipient,
            job.fact.concern,
          );
          if (id) dispatch.inReplyTo = id;
        }
        if (dispatch.recipient && dispatch.request !== options.undelivered && day < last) {
          const address = key(dispatch.recipient, day + 1);
          const bag = outgoing.get(address) ?? [];
          const name = (id: string) => seed.actors.find((a) => a.id === id)!.name;
          bag.push(addressed(job, dispatch, name(actor), name(dispatch.recipient), day, recipientConcern!));
          outgoing.set(address, bag);
        }
      }
      // Account for arrivals first, including a reply on the timeout day.
      options.log?.close(path, steps, day, book);
      const audit = options.audit;
      if (audit?.goals) for (const step of steps) audit.goals.exchange(step, audit.decisions, path.steps);
    },
  });
}
