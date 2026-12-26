// What a kept or cancelled evening does to one person's faith in the other.
// Off by default. From offline rounds 34, 41 and 42 (training/, PR 82):
//   hurt = sensitivity x how sure they were the other would come;
//   a kept evening eases the hurt they carry;
//   once they carry more than the limit, they stop taking the other's word
//   and go by the record, until enough kept evenings bring them back;
//   the limit grows with the evenings kept so far, as they remember them.
// The numbers are assumptions, not measurements of any real couple.
import type { Actor, Step } from "./types";

export const TRUST = { sensitivity: 0.3, limit: 0.5, grows: 0.05, eases: 0.7, faith: 0.95, fade: 0.8 };
// Below the pair encounters' own line for low trust, so their existing rule applies.
const DOUBTED = 30;
export type TrustChange = "hurt" | "eased" | "lost" | "restored";
type Bond = { carried: number; kept: number; missed: number; history: number };

export function trustRules(numbers = TRUST) {
  const bonds = new Map<string, Bond>();
  const key = (actor: string, partner: string) => JSON.stringify([actor, partner]);
  const doubts = (actor: string, partner: string) => {
    const bond = bonds.get(key(actor, partner));
    return !!bond && bond.carried >= numbers.limit + numbers.grows * bond.history;
  };

  // Only a staged attendance scene leaves these notes. A plan, a silence or
  // an evening whose outcome is unknown changes nothing. Someone who cancels
  // is not let down by their own choice.
  function observe(steps: Step[]) {
    for (const step of steps) {
      for (const seen of step.routeNotes?.filter(n => n.type === "attendance" && n.day === step.day) ?? []) {
        if (seen.type !== "attendance" || seen.act === "cancelled") continue;
        const { partner } = seen;
        const bond = bonds.get(key(step.actor, partner)) ?? { carried: 0, kept: 2, missed: 2, history: 0 };
        const before = doubts(step.actor, partner), kept = seen.act === "together";
        const carried = bond.carried;
        const sure = before ? bond.kept / (bond.kept + bond.missed) : numbers.faith;
        bonds.set(key(step.actor, partner), {
          carried: kept ? carried * numbers.eases : carried + numbers.sensitivity * sure,
          kept: bond.kept * numbers.fade + Number(kept),
          missed: bond.missed * numbers.fade + Number(!kept),
          history: bond.history * numbers.fade + Number(kept),
        });
        const after = doubts(step.actor, partner);
        const change: TrustChange | undefined = before !== after ? after ? "lost" : "restored"
          : !kept ? "hurt" : carried ? "eased" : undefined;
        if (change) step.routeNotes!.push({ type: "trust", day: step.day, partner, change });
      }
    }
  }
  // The pair encounters read trust from the approved views. Lend them a copy
  // that also knows about let-downs. The approved view itself never changes,
  // and no other choice in the rehearsal sees this copy.
  const inView = (actors: Actor[]): Actor[] => actors.map(actor => ({
    ...actor,
    get views() {
      const met = actors.filter(p => p.id !== actor.id && doubts(actor.id, p.id)).map(p => p.id);
      return [
        ...actor.views.map(v => met.includes(v.partner) ? { ...v, trust: Math.min(v.trust, DOUBTED) } : v),
        ...met.filter(id => !actor.views.some(v => v.partner === id)).map(partner => ({ partner, trust: DOUBTED })),
      ];
    },
  }));
  return { observe, doubts, inView };
}
