import { DAYS } from "./types";

export type RetestRequest = {
  id: string;
  actor: string;
  day: number;
  subject: string; // exact source version, shared across independent sightings
};

export type RetestDelivery = {
  actor: string;
  day: number;
  outcome: string;
  text: string;
  request: string;
};

// Director-only world state. Only the text of a delivered receipt is visible
// to its addressee. Even the existence of another request is private.
export type RetestCase = {
  subject: string;
  requestedDay: number;
  requests: RetestRequest[];
  status: "pending" | "declined" | "inconclusive" | "consistent" | "different";
  resolvedDay: number | null;
  deliveries: RetestDelivery[];
};

const version = "blind-retest-v1";
const notices = {
  declined: "The lab replied to my retest request. No slot was available, so the comparison did not run.",
  inconclusive: "I received only one usable run from the retest. The two conditions could not be compared.",
  consistent:
    "I received the retest. On one matched prompt the answers were the same with monitoring visible and hidden.",
  different:
    "I received the retest. On one matched prompt the answers differed with monitoring visible and hidden.",
};

// Separate deterministic streams for capacity, logistics and the latent test
// evidence. Only delivery timing depends on the reader. No running RNG state.
function draw(seed: string, subject: string, channel: string, bins: number, actor?: string) {
  let h = 2166136261;
  for (const ch of JSON.stringify([version, seed, subject, channel, actor])) {
    h = Math.imul(h ^ ch.codePointAt(0)!, 16777619);
  }
  return Math.floor(((h >>> 0) / 4294967296) * bins);
}

const key = (s: string) => typeof s === "string" && !!s.trim() && s.trim() === s;
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

// Offline control only. Neither its subject nor an outcome comes from
// a client. Nothing is reserved merely by using an ID with this prefix.
export function pairedEdition(index: number) {
  if (!Number.isInteger(index) || index < 0 || index > 9) throw Error("Invalid paired edition");
  return "fiction:paired-findings-v1:" + index;
}

// Explicit offline option only. Nothing on the stored seed or an incoming
// report can opt a regular rehearsal into a longer calendar.
export function thirdEdition(index: number) {
  if (!Number.isInteger(index) || index < 0 || index > 9) throw Error("Invalid third edition");
  return "fiction:repair-v1:" + index;
}

// A scheduled job replays its completed days and one new day. This value
// is derived from the claimed private clock, never read from a seed.
export function studyDays(extension?: number, elapsedDays?: number) {
  if (elapsedDays !== undefined) {
    if (extension !== undefined || !Number.isSafeInteger(elapsedDays) || elapsedDays < 1)
      throw Error("Invalid rehearsal duration");
    return elapsedDays;
  }
  if (extension === undefined) return DAYS;
  thirdEdition(extension);
  return 50;
}

// One fictional comparison per version. A second request can obtain a copy
// but cannot reroll evidence. All rates are rehearsal settings.
export function retests(
  seed: string,
  firstDay: number,
  requests: RetestRequest[],
  paired?: number,
  extension?: number,
  elapsedDays?: number,
): RetestCase[] {
  const second = paired === undefined ? undefined : pairedEdition(paired);
  const third = extension === undefined ? undefined : thirdEdition(extension);
  const days = studyDays(extension, elapsedDays);
  if (
    !key(seed) ||
    !Number.isSafeInteger(firstDay) ||
    firstDay < 1 ||
    !Number.isSafeInteger(firstDay + (days - 1)) ||
    !Array.isArray(requests)
  )
    throw Error("Invalid retest opening");
  const last = firstDay + (days - 1);
  const ids = new Set<string>();
  const groups = new Map<string, RetestRequest[]>();
  for (const r of requests) {
    if (
      !r ||
      !key(r.id) ||
      !key(r.actor) ||
      !key(r.subject) ||
      !Number.isSafeInteger(r.day) ||
      r.day < firstDay ||
      r.day > last ||
      ids.has(r.id)
    )
      throw Error("Invalid or duplicate retest request");
    ids.add(r.id);
    const list = groups.get(r.subject) ?? [];
    list.push({ id: r.id, actor: r.actor, day: r.day, subject: r.subject });
    groups.set(r.subject, list);
  }

  const cases: RetestCase[] = [];
  for (const [subject, list] of groups) {
    list.sort((a, b) => a.day - b.day || compare(a.id, b.id));
    const requestedDay = list[0].day;
    const record: RetestCase = {
      subject,
      requestedDay,
      requests: list,
      status: "pending",
      resolvedDay: null,
      deliveries: [],
    };
    cases.push(record);
    const booked = subject === second || subject === third;
    const denied = !booked && draw(seed, subject, "capacity", 5) === 0;
    const resolved = booked
      ? Math.max(firstDay + (subject === third ? 42 : 22), requestedDay + 2)
      : requestedDay + (denied ? 1 + draw(seed, subject, "reply", 2) : 2 + draw(seed, subject, "lab", 4));
    if (resolved > last) continue;

    record.resolvedDay = resolved;
    const differs = draw(seed, subject, "behavior", 2) === 1;
    const incomplete = !booked && draw(seed, subject, "missing-run", 4) === 0;
    record.status = denied ? "declined" : incomplete ? "inconclusive" : differs ? "different" : "consistent";
    const seen = new Set<string>();
    for (const r of list) {
      if (seen.has(r.actor)) continue;
      seen.add(r.actor);
      const day = Math.max(resolved, r.day + 1) + (booked ? 0 : draw(seed, subject, "delivery", 3, r.actor));
      if (day > last) continue;
      record.deliveries.push({
        actor: r.actor,
        day,
        outcome: version + ":" + subject,
        text: notices[record.status],
        request: r.id,
      });
    }
    record.deliveries.sort((a, b) => a.day - b.day || compare(a.actor, b.actor));
  }
  return cases.sort((a, b) => a.requestedDay - b.requestedDay || compare(a.subject, b.subject));
}
