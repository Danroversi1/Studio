// Each public act is addressed to the other participant. Private priorities,
// scores and proposed choices are never evidence for the other side.
import { isDeepStrictEqual as same } from "node:util";
import { reserve, type Booking } from "./intention-book";
import type { Attendance, Performance } from "./route-experience";
import type { Choice } from "./evening-choice";

type Notice = { from: string; to: string; day: number; booked: number } & (
  | { act: "arrived" }
  | { act: "cancelled"; reason: Extract<Choice,{ move:"cancel" }>["reason"] }
  | { act: "proposed"; reason: Extract<Choice,{ move:"renegotiate" }>["reason"]; next: number }
  | { act: "agreed" | "declined"; next: number }
);
export type Slot = { booking: Booking; change?: [Notice,Notice] };
export type Evening = { slot: Slot; day: number; choices: [Choice,Choice]; notices: Notice[] };
export type Result = "together" | "broken" | "moved" | "declined" | "unknown";
const address = (p: Performance, day: number) => ({ from:p.actor, to:p.partner, booked:p.day, day });

export function due(slot: Slot) {
  const { booking:b, change } = slot;
  if (reserve(...b.plans,b.closing).due !== b.due) throw Error("Changed original date");
  if (!change) return b.due;
  const [offer,reply] = change;
  if (change.length !== 2 || offer.act !== "proposed" || reply.act !== "agreed" ||
      !["another priority","a conflicting obligation","I need more time"].includes(offer.reason) ||
      offer.day !== b.due || reply.day !== b.due || offer.booked !== b.plans[0].day || reply.booked !== b.plans[0].day ||
      offer.next !== b.due + 1 || reply.next !== offer.next ||
      !b.plans.some(p => p.actor === offer.from && p.partner === offer.to) ||
      reply.from !== offer.to || reply.to !== offer.from) throw Error("Unverified replacement");
  return offer.next;
}

// Resolve the two independent choices before travel. No one can arrive
// and simultaneously receive a cancellation or move the appointment.
export function exchange(slot: Slot, choices: [Choice,Choice]): Evening {
  const day = due(slot);
  const { plans } = slot.booking;
  if (choices.length !== 2 || !choices.every((c,i) => c.day === day && c.actor === plans[i].actor))
    throw Error("Wrong participants or date");
  const notices: Notice[] = [];
  const evening = { slot, day, choices, notices };
  if (choices.some(c => c.move === "unavailable")) return evening;
  choices.forEach((c,i) => {
    if (c.move === "cancel") notices.push({ ...address(plans[i],day), act:"cancelled", reason:c.reason });
  });
  if (notices.length) return evening;
  const i = choices.findIndex(c => c.move === "renegotiate");
  if (i >= 0) {
    const c = choices[i];
    if (slot.change || c.move !== "renegotiate" || !c.acceptsTomorrow) throw Error("Invalid move");
    notices.push({ ...address(plans[i],day), act:"proposed", next:day+1, reason:c.reason });
    notices.push({ ...address(plans[1-i],day), next:day+1,
      act:choices[1-i].acceptsTomorrow ? "agreed" : "declined" });
  } else {
    if (!choices.every(c => c.move === "protect")) throw Error("Missing decisions");
    for (const p of plans) notices.push({ ...address(p,day), act:"arrived" });
  }
  return evening;
}

// Validate exact observed messages before settlement. An unaccepted offer
// cannot become a cancellation. A new date has no goal credit of its own.
export function witnessed(e: Evening): Result {
  const { slot, day, choices, notices } = e;
  const expected = exchange(slot, choices);
  if (expected.day !== day || !same(expected.notices,notices)) throw Error("Invalid delivery");
  if (!notices.length) return "unknown";
  if (notices[0].act === "cancelled") return "broken";
  if (notices[0].act === "proposed") return notices[1].act === "agreed" ? "moved" : "declined";
  return "together";
}

export function replacement(e: Evening): Slot {
  if (witnessed(e) !== "moved") throw Error("No agreed replacement");
  const result: Slot = { booking:e.slot.booking, change:[e.notices[0],e.notices[1]] };
  due(result);
  return result;
}

export function attendance(e: Evening): Attendance[] {
  witnessed(e);
  return e.notices.flatMap(n => {
    if (n.act !== "arrived" && n.act !== "cancelled") return [];
    const p = e.slot.booking.plans.find(p => p.actor === n.from)!;
    return [{ actor:p.actor, partner:p.partner, concern:p.concern, day:e.day,
      act:n.act === "arrived" ? "attended" as const : "cancelled" as const }];
  });
}
