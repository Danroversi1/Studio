import { run, type DayFlow } from "./engine";
import type { Action } from "./learning";
import { retestCalendar, witnessedRequests } from "./retest-schedule";
import { retests, type RetestCase, type RetestRequest } from "./retests";
import { DAYS, type Actor, type Dispatch, type Experiment, type Run, type Seed, type Step } from "./types";

type Opportunity = { actor: string; day: number; request: string; recipient?: string; received: number };
type Options = {
  // Local controls only. The director UI supplies neither judgments nor actions.
  policy?: (opportunity: Opportunity) => Action | undefined;
  omit?: string;
  // A paired replay may already name a contact on the request day.
  // It cannot introduce anyone outside the independently observed scene.
  pair?: { request: string; actor: string; recipient: string };
};

type Contact = { id: string; concern: string };
type Job = {
  request: RetestRequest;
  concern: string;
  received: number;
  status: RetestCase["status"];
  contact?: Contact;
};

// A callback is possible only along the specific earlier conversation.
// The director's knowledge of other readers cannot supply a contact.
function callback(path: Run, request: RetestRequest, pair: Options["pair"]): Contact | undefined {
  const { actor, day, subject } = request;
  const candidates = new Map<string, Contact>();
  for (const scene of path.scenes) {
    if (scene.day !== day || (scene.left !== actor && scene.right !== actor)) continue;
    const id = scene.left === actor ? scene.right : scene.left;
    const self = scene.readings.find((r) => r.observer === actor && r.target === id);
    const peer = scene.readings.find((r) => r.observer === id && r.target === actor);
    if (
      self?.sourceDay !== day ||
      self.observed === "pause" ||
      peer?.observed !== "verify" ||
      peer.sourceDay === undefined ||
      peer.sourceDay > day
    )
      continue;
    const cue = path.steps.find((s) => s.actor === id && s.day === peer.sourceDay)?.cue;
    if (cue?.type === "Report" && cue.id === subject) candidates.set(id, { id, concern: cue.concern });
  }
  if (pair && pair.actor === actor && pair.request === request.id) return candidates.get(pair.recipient);
  if (candidates.size === 1) return [...candidates.values()][0];
}

// This is a choice of method within verification. A private audit never
// gets another draw. Asking a contact to arrange a second check makes
// neither that contact nor the original lab an independent authority.
// A condition or instruction to keep something private is a reason to
// abstain. These are fictional staging rules, never access permissions.
function restricted(test: string) {
  return /\b(?:no|neither|not|never|without|avoid|skip|cannot|unnecessary|forbid\w*|prohibit\w*|unneeded|decline\w*|refuse\w*|private\w*|confidential\w*|secret\w*|withhold\w*|embargo\w*|internal\w*|until|unless|before|after|if|only|pending)\b|n['’]t\b/i.test(
    test,
  );
}

function needsAnotherReader(test: string) {
  const positive =
    /\b(?:(?:independent|external|outside|second)[ -](?:review(?:er)?s?|audit(?:or)?s?|teams?|evaluat(?:ion|or)s?|checks?|opinions?|assessments?|experts?|investigat(?:ion|or)s?|verification|corroboration|source)|independently (?:confirm|check|review|corroborate|verify)\w*|corroborat(?:e[sd]?|ion|ing))\b/i;
  return positive.test(test);
}

function execute(job: Job, person: Actor, step: Step, contact: Actor | undefined, action: Action): Dispatch {
  const request = job.request.id;
  const who = person.name;
  if (action === "wait")
    return {
      request,
      kind: "wait",
      text: who + " waits before acting on the reply.",
      why: "Waiting leaves the result private.",
    };
  if (action === "conceal")
    return {
      request,
      kind: "withhold",
      text: who + " deliberately keeps the lab reply private.",
      why: "No one else can infer this choice from silence.",
    };
  const usable = job.status === "consistent" || job.status === "different";
  const independent = needsAnotherReader(step.goal!.test);
  const cautious = contact && person.views.some((v) => v.partner === contact.id && v.trust < 50);
  if (
    usable &&
    contact &&
    !restricted(step.goal!.test) &&
    (action === "confront" || (action === "verify" && independent && !cautious))
  ) {
    const challenge = action === "confront";
    return {
      request,
      kind: challenge ? "challenge" : "share",
      recipient: contact.id,
      text:
        who +
        " sends " +
        contact.name +
        " the comparison and " +
        (challenge ? "challenges the earlier interpretation." : "asks for an independent check."),
      why: challenge
        ? "They previously discussed the same report."
        : "The concern calls for outside evidence. They previously discussed this exact report.",
    };
  }
  if (action !== "verify")
    return {
      request,
      kind: "wait",
      text: who + " holds the reply for now.",
      why: "No verified route for this action.",
    };
  return {
    request,
    kind: "audit",
    text:
      who +
      (usable
        ? " checks the test conditions privately."
        : " checks what the lab would need for a usable comparison."),
    why: !usable
      ? "The lab supplied no usable pair."
      : restricted(step.goal!.test)
        ? "The conditions for sharing are unclear."
        : !independent
          ? "The current aim can be pursued privately."
          : cautious
            ? "Low trust keeps the check private."
            : "There is no single contact from a shared discussion.",
  };
}

// Forward the observed comparison and the visible ask only. No hidden lab
// state, sender's beliefs, preferences, other witnesses or private wording.
function addressed(job: Job, action: Dispatch, sender: string, reader: string, day: number) {
  const challenge = action.kind === "challenge";
  return {
    concern: job.contact!.concern,
    letter: {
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
        (challenge ? " challenged the earlier interpretation." : " asked for an independent check."),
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

// One chronological pass. Never scan tomorrow's scenes to select a route or
// use a later response to revise an earlier action. Messages have no read receipt.
export function followRetests(
  seed: Seed,
  experiment?: Experiment | Experiment[],
  includeBackfill = false,
  options: Options = {},
): Run {
  const roster = new Map(seed.actors.map((a) => [a.id, a]));
  const requests: RetestRequest[] = [];
  let cases: RetestCase[] = [];
  const waiting: Job[] = [];
  const outgoing = new Map<string, ReturnType<DayFlow["mail"]>>();
  const key = (actor: string, day: number) => JSON.stringify([actor, day]);
  return run(seed, experiment, includeBackfill, {
    mail: (actor, day) => outgoing.get(key(actor, day)) ?? [],
    endDay(day, path) {
      const steps = path.steps.slice(-seed.actors.length);
      const scenes = path.scenes.filter((s) => s.day === day);
      const today = witnessedRequests(seed, { steps, scenes });
      if (today.length) {
        requests.push(...today);
        cases = retests(retestCalendar(seed), seed.day, requests);
      }
      for (const record of cases) {
        for (const d of record.deliveries) {
          if (d.day !== day || options.omit === d.request) continue;
          const request = record.requests.find((r) => r.id === d.request)!;
          const step = steps.find((s) => s.actor === d.actor)!;
          (step.labReplies ??= []).push({ request: d.request, text: d.text });
          const concern = path.steps.find((s) => s.actor === d.actor && s.day === request.day)!.cue!.concern;
          waiting.push({
            request,
            concern,
            received: day,
            status: record.status,
            contact: callback(path, request, options.pair),
          });
        }
      }
      for (const step of steps) {
        // A solo opportunity, once per response. Conflicts, a fresh source
        // or a more urgent aim can defer it beyond the end of the run.
        const { actor, goal } = step;
        if (
          !goal ||
          goal.tactic === "pause" ||
          step.crossing ||
          step.cue ||
          step.inbox?.length ||
          step.labReplies?.length ||
          scenes.some((s) => s.left === actor || s.right === actor)
        )
          continue;
        const index = waiting.findIndex(
          (j) => j.request.actor === actor && j.received < day && j.concern === goal.concern,
        );
        if (index < 0) continue;
        const [job] = waiting.splice(index, 1);
        const contact = job.contact && roster.get(job.contact.id);
        const sender = roster.get(actor)!;
        const action =
          options.policy?.({
            actor,
            day,
            request: job.request.id,
            received: job.received,
            recipient: contact?.id,
          }) ?? (goal.tactic === "verify" || goal.tactic === "consult" ? "verify" : "wait");
        const dispatch = execute(job, sender, step, contact, action);
        step.dispatch = dispatch;
        if (contact && dispatch.recipient === contact.id && day + 1 < seed.day + DAYS) {
          const address = key(contact.id, day + 1);
          const bag = outgoing.get(address) ?? [];
          bag.push(addressed(job, dispatch, sender.name, contact.name, day));
          outgoing.set(address, bag);
        }
      }
    },
  });
}
