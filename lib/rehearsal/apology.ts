import type { Experience } from "./decision";
import { probe } from "./learning";
import { datedPriorities, type Priority } from "./undertaking";

export type DemandLink = { request: string; sent: number };
type FollowUp = DemandLink & {
  actor: string;
  partner: string;
  concern: string;
  subject: string;
  dispatched: number;
  alert: number;
  kind: "demand" | "gentle";
};

// Only the message and its link leave the sender. The trace is for offline
// inspection by the director, never an observation in the recipient's path.
export type ApologyDecision = {
  actor: string;
  partner: string;
  request: string;
  day: number;
  earlier: DemandLink;
  source: string;
  weight: number;
  alert: number;
  value: number;
  wait: number;
  verify: number;
  evidence?: string;
  draw: number;
  explore: boolean;
  chosen: "apologize" | "wait" | "verify";
  apologize: boolean;
  reconsidered: boolean;
};

// One private outbox per rehearsal. Deliberately no path, delivery status,
// reader state or acceptance result in this interface.
export function apologyChoices(
  opening: Pick<Experience, "seed" | "situation" | "policies" | "subject">,
  priorities: readonly Priority[],
) {
  const { seed, situation, policies } = opening;
  const sent = new Map<string, { earlier: DemandLink; declined?: DemandLink }>();
  return (move: FollowUp): ApologyDecision | undefined => {
    const { actor, partner, request, alert } = move;
    if (actor === partner || ![seed, situation, actor, partner, request, move.concern].every(v => v.trim()) ||
        !Number.isSafeInteger(move.dispatched) || move.dispatched < 1 ||
        !Number.isSafeInteger(move.sent) || move.dispatched >= move.sent ||
        !Number.isFinite(alert) || alert < 0 || alert > 1)
      throw Error("Invalid apology opportunity");
    const key = JSON.stringify([actor, partner, move.concern]);
    if (move.kind === "demand") {
      if (move.subject === opening.subject) sent.set(key, { earlier: { request, sent: move.sent } });
      else sent.delete(key);
      return;
    }
    const prior = sent.get(key);
    if (!prior || prior.earlier.request === request || prior.earlier.sent >= move.dispatched) return;
    const { earlier, declined } = prior;
    if (declined && (declined.request === request || declined.sent >= move.sent)) return;

    const matches = policies.filter(p => p.actor === actor && p.situation === situation);
    if (matches.length > 1) throw Error("Ambiguous apology policy");
    const baseline = matches[0]?.prior;
    if (baseline?.wait === undefined || baseline.verify === undefined) return;
    if (![baseline.wait, baseline.verify].every(v => Number.isFinite(v) && Math.abs(v) <= 1))
      throw Error("Invalid leaning");
    const own = datedPriorities(priorities, actor, move.sent);
    const candor = own.find(p => p.serves === "candor");
    if (!candor) return;
    const evidence = own.find(p => p.serves === "evidence");
    const wait = baseline.wait;
    const verify = Math.min(1, baseline.verify + (evidence?.weight ?? 0) / 400);
    const value = candor.weight / 400 + 0.15 * (1 - 2 * alert);

    // The existing seeded tie/exploration routine needs a third action ID.
    // Its slot carries only the apology score. No confrontation leaning or
    // lessons enter this choice and it never trains another action.
    const choice = probe({
      id: JSON.stringify(["apology-v1", partner, earlier.request, request]),
      actor, recipient: partner, situation, day: move.sent,
    }, seed, { wait, verify, confront: value }, []);
    const apologize = choice.on === "confront";
    const chosen = apologize ? "apologize" : choice.on === "verify" ? "verify" : "wait";
    // After declining, one later distinct question permits reconsideration.
    // Sending an apology consumes the opportunity even if the letter is lost.
    if (apologize || declined) sent.delete(key);
    else prior.declined = { request, sent: move.sent };
    return {
      actor, partner, request, day: move.sent, earlier, source: candor.source, weight: candor.weight,
      alert, value, wait, verify, ...(evidence && { evidence: evidence.source }),
      chosen, draw: choice.draw, explore: choice.explore, apologize, reconsidered: declined !== undefined,
    };
  };
}
