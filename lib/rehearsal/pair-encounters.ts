import type { RecordEncounter } from "./encounter-readings";
import { readingGoals } from "./reading-goals";
import type { Actor, Goal, Scene, Step, Tactic } from "./types";
import type { FrameSide, PairSide, RelationshipFrame, RelationshipPolicy } from "./frames";

// A partner gets the act they witnessed, never the other person's deliberation.
// Only the central character carries their own change of attention across scenes.
type Outlook = FrameSide["outlook"];
type Reading = { outlook: Outlook; line: string };
type History = {
  hub: Reading; other: Reading; thread: number; day: number; pending: boolean; followedPlan: boolean;
};
// These are rehearsal assumptions, local to the two relationship frames.
const distance = { open: 0, guarded: 1, strained: 2 };
const stressMargin = 10;
const lowTrust = 35;

function opening(frame: RelationshipFrame, side: "hub" | "other", partner: string): Reading {
  const outlook = frame.policy[side].outlook;
  const options = frame.kind === "research"
    ? { open: side === "hub" ? "We’re just talking shop. I can leave my own work out of it."
          : "I trust " + partner + " to tell me where my argument fails.",
        guarded: "I’m not sure how much " + partner + " wants to hear.",
        strained: "I expect criticism from " + partner + "." }
    : { open: side === "hub" ? "I can ask for more time if I need to."
          : "We both get a say in how we spend our time.",
        guarded: "I’m not sure we mean the same thing by making time.",
        strained: "My plans usually come second." };
  return { outlook, line: options[outlook] };
}

type Person = {
  actor: Actor; partner: string; step: Step; rule: FrameSide; prior: Reading;
};
function underStrain(p: Person) {
  return p.step.stress >= p.actor.threshold - stressMargin;
}
function wary(p: Person) {
  return underStrain(p) || p.prior.outlook === "strained" || p.rule.knowledge === "misbeliefs" ||
    (p.actor.views.find(v => v.partner === p.partner)?.trust ?? 50) < lowTrust;
}

type Response = { visible?: string; action: string; reading: Reading; why: string };
type Meeting = { result?: import("./goal-policy").MeetingResult; other: Response; hub: Response; pending: boolean; cause: string; question: string };
function respond(p: Person, action: string, outlook: Outlook, line: string, why: string): Response {
  return { action: p.actor.name + " " + action, reading: { outlook, line }, why };
}

// The visitor chooses what to disclose from their own knowledge. An unknown
// result is never staged as an admission or passed off as evidence.
function research(other: Person, hub: Person, returning: boolean): Meeting {
  const a = other.actor.name, b = hub.actor.name;
  const candid = !returning && other.rule.behavior === "share" && other.rule.knowledge === "knows" &&
    other.prior.outlook !== "strained" && !underStrain(other);
  const prompt = returning
    ? (other.prior.outlook === "strained" ? "asked which part of the method was in doubt."
        : "asked which check to try first.")
    : candid ? "described a mistake in their own result and asked " + b + " whether to publish."
    : other.rule.knowledge === "suspects" ? "raised a possible flaw and asked how to test it."
    : other.rule.knowledge === "misbeliefs" ? "argued for a favored explanation and invited a counterexample."
    : "asked what test could overturn a finding without naming a result.";
  const sensitive = hub.rule.knowledge === "conceals" || hub.rule.knowledge === "misbeliefs" ||
    hub.rule.knowledge === "suspects";
  const pressure = sensitive || wary(hub);
  const pause = hub.step.stress >= hub.actor.threshold ||
    (!returning && hub.rule.behavior === "recheck" && pressure);
  // Candor can still cost attention even if the researcher manages an answer.
  hub.step.afterMeeting = pause || (pressure && candid) ? "distracted" : "present";
  const answer = pause
    ? candid ? "advised waiting for another test, then fell silent instead of explaining why."
      : "asked for time to recheck the method and left the question open."
    : returning ? "came back with a test for the question they had left open."
    : "walked through a test that could disprove the claim.";
  const observer = pause
    ? wary(other)
      ? respond(other, prompt, "strained", "I think " + b + " doubts my work.",
          underStrain(other) ? "I was already on edge and heard the pause as criticism."
            : "I was braced for criticism and took the pause as confirmation.")
      : respond(other, prompt, "guarded", "There may be something " + b + " can’t tell me.",
          "I expected an exchange of ideas and got a pause where the explanation should have been.")
    : respond(other, prompt, "open", "I can bring " + b + " an unfinished result.",
        returning ? "I was waiting for an answer, and they came back with a test."
          : "I wanted a serious challenge and got a concrete way to check my work.");
  const recipient = candid
    ? respond(hub, answer, "open", "I owe " + a + " the same candor.",
        sensitive ? "Hearing a peer admit a mistake made my own reservations harder to ignore."
          : "Their admission made it easier for me to question the method.")
    : returning
      ? respond(hub, answer, "open", "I can take time to check a claim with " + a + ".",
          "I was given time and the question stayed on the method.")
      : respond(hub, answer, pressure ? "guarded" : "open",
          pressure ? "I need to choose my words around " + a + "." : "We can test this together.",
          pressure ? "My own doubts made a question about method feel personal."
            : "I could answer the question without defending a conclusion.");
  return {
    result: pause ? "deferred" : "test-offered",
    other: observer, hub: recipient, pending: pause && !returning,
    cause: returning ? "Morning · An unanswered question brings the researchers back together."
      : "Morning · One researcher asks another for a second opinion.",
    question: pause ? "Does " + a + " give " + b + " room to think or ask what made them stop?"
      : "Does " + b + " volunteer to put their own work through the same test?",
  };
}

// Only a visible response crosses to the other side. A delayed answer is
// ambiguous: the observer's history and stress determine its interpretation.
function home(other: Person, hub: Person, returning: boolean, carry: boolean): Meeting {
  const a = other.actor.name, b = hub.actor.name;
  const distracted = carry && hub.step.afterMeeting === "distracted";
  const pressed = underStrain(hub) || distracted;
  const wait = hub.step.stress >= hub.actor.threshold || (pressed && hub.rule.behavior === "defer");
  const anxious = wary(other);
  const deadline = other.rule.behavior === "pursue" && other.rule.knowledge === "knows";
  const explained = wait && hub.rule.knowledge === "knows";
  const act = explained ? "admitted feeling preoccupied and asked for more time."
    : wait ? (distracted ? "lost the thread and asked to decide later." : "asked to postpone the decision.")
    : returning ? "returned with a time already marked off for the two of them."
    : distracted ? "put the distraction aside and offered a time they could protect."
    : "offered a specific time to be together.";
  // The partner has no access to why the answer was late, or even whether
  // there was an earlier meeting. Their own opportunity can expire meanwhile.
  const proceed = wait && deadline && (anxious || other.prior.outlook !== "open" || returning);
  const request = proceed
    ? "asked for a time, then told " + b + " they would accept the offer after all."
    : returning ? (other.prior.outlook === "strained"
      ? "asked to see the time blocked out before changing any plans."
      : "asked what time was still theirs to keep.")
    : deadline ? "asked for a time before answering an offer of their own."
    : other.rule.knowledge === "conceals" ? "asked for a firm time without saying what else was at stake."
    : other.prior.outlook === "strained" ? "asked for a date they could count on this time."
    : "asked when they could make time for each other.";
  const partner = wait
    ? anxious || returning
      ? respond(other, request, "strained", returning ? "I can’t keep my plans on hold for " + b + "."
          : explained ? "I think " + b + " is trying to let me down gently."
          : "I think " + b + " chose work over me again.",
          returning ? "I waited for a second answer and got another delay."
            : underStrain(other) ? "Under pressure myself, I heard the delay as a choice against me."
            : "The delay fit my fear that my plans would come second.")
      : respond(other, request, "guarded", "I wonder what’s pulling " + b + " away.",
          "I expected time together, but a delay alone doesn’t tell me why.")
    : respond(other, request, "open", returning ? "I may have misread the delay. There’s room for us."
        : "I can count on " + b + " to make time.",
        returning ? "I had doubts until I saw the time already marked off."
          : "I asked for something concrete and got an actual time.");
  const self = proceed
    ? respond(hub, act, "strained", "I can’t assume " + a + " will wait for me.",
        "I expected more time, but they told me they were taking the offer.")
    : wait
      ? respond(hub, act, hub.prior.outlook === "open" ? "open" : "guarded",
          hub.prior.outlook === "open" ? "I think " + a + " understands why I need time."
            : "I’m not sure how long " + a + " will wait.",
          distracted ? "Still turning over the earlier question, I took the request for a time as room to postpone."
            : "I was already under pressure when they asked for a firm time.")
      : respond(hub, act, "open", "We can make plans that leave room for both of us.",
          returning ? "Their question gave me another chance to make good on the delay."
            : "A specific request made it possible to offer time I could protect.");
  // A director may see an unstated stake or the effort of putting a
  // distraction aside. A witness only sees the request or offer itself.
  if (!returning && !proceed && (deadline || other.rule.knowledge === "conceals"))
    partner.visible = a + " asked for a firm time.";
  if (!wait && !returning && distracted) self.visible = b + " offered a time they could protect.";
  return { result: wait ? "deferred" : "time-offered", other: partner, hub: self, pending: wait && !returning && !proceed,
    cause: returning ? "Evening · A time left unsettled comes up again."
      : "Evening · Two people need to agree on time together.",
    question: proceed ? "Does " + b + " ask to be included in " + a + "’s plans or let the evening go?"
      : wait ? "Does " + a + " say what the delay costs, or make a plan without " + b + "?"
      : "Does " + a + " trust the offer or ask what happens if work calls?" };
}

// A proposed move becomes an observed act only if the original concern is
// live and an encounter actually occurs. A hold never creates a new meeting.
function followUp(frame: RelationshipFrame, visitor: Person, host: Person): Meeting | undefined {
  const peer = frame.kind === "research";
  const planned = (p: Person) => {
    const next = p.step.goal?.readingMove;
    return next?.partner === p.partner ? next.move : undefined;
  };
  const lead = planned(visitor), reply = planned(host);
  if (!lead && !reply) return;
  const act = (move: typeof lead) => {
    switch (move) {
      case "test": return "proposed checking the result against another example.";
      case "challenge": return "asked what finding would disprove the claim.";
      case "ask": return peer ? "asked which part of the method was still in doubt." : "asked what time was still possible.";
      case "offer": return peer ? "offered to check the method together." : "offered to rearrange their own plans.";
      case "plan": return "proposed setting aside a specific time for them both.";
      case "pursue": return "said they would make separate plans.";
      case "pause": return "let the question sit without answering.";
    }
  };
  const a = visitor.actor.name, b = host.actor.name;
  const delayed = reply === "pause" || (!reply && (host.step.stress >= host.actor.threshold ||
    (!peer && host.step.afterMeeting === "distracted" && host.rule.behavior === "defer")));
  const apart = lead === "pursue" || reply === "pursue";
  const start = act(lead) ?? (peer ? "asked which check would help." : "asked when they could make time together.");
  const answer = act(reply) ?? (delayed ? "asked for more time to consider the question."
    : apart ? "acknowledged the change of plans." : peer ? "suggested another check of the method."
    : "offered a specific time to be together.");
  if (peer) host.step.afterMeeting = delayed ? "distracted" : "present";
  const other = delayed
    ? respond(visitor, start, wary(visitor) ? "strained" : "guarded",
        "I still don’t know where " + b + " stands.", "I was waiting for an answer and didn’t get one.")
    : apart
      ? respond(visitor, start, "guarded", "I can’t assume we’re making plans together.",
          "We spoke about making separate plans.")
      : respond(visitor, start, "open", "I think we can keep talking.", "I got a response I could work with.");
  const hub = delayed
    ? respond(host, answer, "guarded", "I’m unsure how much time I have.", "I left the exchange unsettled.")
    : apart
      ? respond(host, answer, "guarded", "I should check before I count on time together.",
          "Separate plans came up in the conversation.")
      : respond(host, answer, "open", "I think we can take another step together.",
          "I could offer something concrete this time.");
  return { other, hub, pending: false,
    cause: (peer ? "Morning" : "Evening") + " · Yesterday’s reading leads to another exchange.",
    question: delayed ? "Does " + a + " wait for an answer from " + b + "?"
      : peer ? "Does " + a + " ask " + b + " to try the check together?"
      : "Does " + a + " leave room for " + b + " in the next plan?" };
}

function side(person: Person, response: Response): PairSide {
  return { actor: person.actor.id, partner: person.partner, action: response.action,
    before: person.prior.line, after: response.reading.line, why: response.why };
}

// Own agenda first, then an approved addressee, then a move within their
// standing. The role is never inferred from the words used in a concern.
export function frameIntention(frame: RelationshipFrame, hold: boolean): Pick<Goal,"partners"|"tactic"|"task"|"why"> {
  const peer = frame.kind === "research";
  const tactic: Tactic = hold ? "pause" : peer ? "probe" : "plan";
  return { partners: [frame.hub], tactic,
    task: hold ? "Leave the question for another day." : peer
      ? "Ask a peer how to test the claim." : "Find a time both people can protect.",
    why: hold ? "The director chose to hold back on this concern." : peer
      ? "A fellow researcher can challenge the method." : "Each person has a say in their shared time." };
}

export function encounters(policy: RelationshipPolicy, actors: Actor[], withoutCarry = false, record?: RecordEncounter,
  policyAudit?: import("./goal-policy").GoalPolicy) {
  const goals = readingGoals();
  const cast = new Map(actors.map(a => [a.id,a]));
  const previous = new Map<string,History>();
  const frames = [...policy.frames].sort((a,b) => Number(a.kind === "home") - Number(b.kind === "home"));
  return {
    adopt: goals.adopt,
    paired: (a: string, b: string) => frames.some(f =>
      (f.hub === a && f.other === b) || (f.hub === b && f.other === a)),
    play(steps: Step[], scenes: Scene[]) {
      const today = new Map(steps.map(s => [s.actor,s]));
      for (const frame of frames) {
        const { other, hub, kind, concern } = frame;
        const lead = today.get(other), reply = today.get(hub);
        if (!lead?.goal || !reply?.goal || lead.goal.concern !== concern || lead.goal.tactic === "pause") continue;
        const day = lead.day, last = previous.get(kind);
        const returning = !!last?.pending && day === last.day + 1;
        // Silence, a calendar tick or a new rendering alone is not evidence.
        const invited = lead.directorBeats?.some(b => b.links?.some(l => l.actor === other && l.concern === concern));
        // A proposal can prompt a follow-up. The follow-up cannot keep
        // manufacturing a meeting every morning on its own. A fresh cue,
        // director link or threshold crossing can reopen this conversation.
        if (last?.followedPlan && !invited && !lead.crossing && !reply.crossing &&
            lead.cue?.concern !== concern && !reply.cue && !reply.directorBeats?.length) continue;
        const response = reply.goal.readingMove;
        const reachingOut = response?.partner === other && response.move !== "pause";
        if (last && !returning && !reachingOut && !lead.changed && !lead.crossing && !reply.crossing &&
            lead.cue?.concern !== concern && !invited) continue;
        const visitor = { partner: hub, actor: cast.get(other)!, step: lead, rule: frame.policy.other,
          prior: last?.other ?? opening(frame, "other", cast.get(hub)!.name) };
        const host = { partner: other, actor: cast.get(hub)!, step: reply, rule: frame.policy.hub,
          prior: last?.hub ?? opening(frame, "hub", cast.get(other)!.name) };
        const follow = followUp(frame, visitor, host);
        const meeting = follow ??
          (kind === "research" ? research(visitor, host, returning) : home(visitor, host, returning, !withoutCarry));
        const thread = last?.thread ?? scenes.length;
        const gap = Math.abs(distance[meeting.other.reading.outlook] - distance[meeting.hub.reading.outlook]);
        const scene: Scene & { perspective: NonNullable<Scene["perspective"]> } = {
          day, left: other, right: hub, thread, repeat: !!last, cause: meeting.cause,
          question: meeting.question, readings: [], perspective: { kind, gap,
            sides: [side(visitor, meeting.other), side(host, meeting.hub)] } };
        scenes.push(scene);
        if (meeting.result) policyAudit?.meeting(frame, lead, meeting.result);
        if (record) {
          const witness = (p: Person, response: Response) => ({
            name: p.actor.name, stress: p.step.stress, aim: p.step.goal!.aim,
            visible: response.visible ?? response.action, outlook: p.prior.outlook, nextOutlook: response.reading.outlook,
            distracted: !withoutCarry && kind === "home" && p.step.afterMeeting === "distracted",
          });
          record(scene, frame, [witness(visitor, meeting.other), witness(host, meeting.hub)]);
          goals.remember(scene, today);
        }
        const [left, right] = scene.perspective.sides;
        previous.set(kind, { day, thread, pending: meeting.pending, followedPlan: !!follow,
          other: { ...meeting.other.reading, line: left.after }, hub: { ...meeting.hub.reading, line: right.after } });
      }
    },
  };
}
