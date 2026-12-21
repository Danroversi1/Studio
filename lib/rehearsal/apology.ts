import type { Experience } from "./decision";
import { decideUndertaking, type Priority } from "./undertaking";

export type DemandLink = { request: string; sent: number };
type FollowUp = DemandLink & {
  actor: string;
  partner: string;
  concern: string;
  subject: string;
  dispatched: number;
  kind: "demand" | "gentle";
};

// One private outbox per rehearsal. Deliberately no path, delivery status,
// reader state, acceptance result or pressure estimate in this interface.
export function apologyChoices(
  opening: Pick<Experience, "seed" | "situation" | "policies" | "subject">,
  priorities: readonly Priority[],
) {
  const { seed, situation, policies } = opening;
  const sent = new Map<string, DemandLink>();
  return (move: FollowUp) => {
    const { actor, partner, request } = move;
    // Later reports can use a different decision policy. Address the
    // original demand only on the same concern, using its frozen policy.
    const key = JSON.stringify([actor, partner, move.concern]);
    if (move.kind === "demand") {
      if (move.subject === opening.subject) sent.set(key, { request, sent: move.sent });
      else sent.delete(key);
      return;
    }
    const earlier = sent.get(key);
    if (!earlier || earlier.request === request || earlier.sent >= move.dispatched ||
        move.dispatched >= move.sent) return;
    const matches = policies.filter(p => p.actor === actor && p.situation === situation);
    if (matches.length > 1) throw Error("Ambiguous apology policy");
    const person = matches[0];
    if (!person || person.prior.wait === undefined || person.prior.verify === undefined ||
        person.prior.confront === undefined ||
        !priorities.some(p => p.actor === actor && p.serves === "candor" && p.day < move.sent))
      return;

    const id = JSON.stringify([earlier.request, earlier.sent, request]);
    const decision = decideUndertaking(
      { id, situation, seed }, { ...person, priorities }, actor, partner, move.sent, { kind: "apologize" },
    );
    if (!decision) return;
    // A lost letter or an unseen rejection cannot grant another chance.
    sent.delete(key);
    return { earlier, decision };
  };
}
