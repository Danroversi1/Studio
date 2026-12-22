// Offline only. One undertaking to wait for a specific independent check.
export type PromiseThread = { checker: string; requester: string; release: string; request: string };

// day is the independently established event date. Only the checker's own
// first dispatch needs no delivery record. A receipt proves the requester
// received the completed check, never just a comparison or "I'm on it".
export type PromiseRecord = PromiseThread & { day: number; to: string } & (
  | { kind: "promise" | "first-recommendation" | "check-receipt"; delivered: number }
  | { kind: "first-check-dispatch" }
);

// A report alleges a recommendation on "day". It is never a dated proof
// of the first recommendation. A missing dispatch is not an observation.
export type PromiseClaim = PromiseThread & {
  kind: "claim";
  from: string;
  to: string;
  day: number;
  sent: number;
  delivered: number;
};
export type PromiseUnsent = PromiseThread & { kind: "still-unsent"; observer: string; day: number };
export type PromiseReading =
  | { verdict: "kept" | "broken"; source: "direct"; confidence: "confirmed" }
  | { verdict: "possible-breach"; source: "hearsay"; confidence: "tentative" }
  | { verdict: "unknown" | "no-witnessed-promise"; source: "none"; confidence: "none" };

const date = (n: number) => Number.isSafeInteger(n) && n > 0;
const valid = (id: string) => typeof id === "string" && !!id && id === id.trim();

// An upstream record must establish that a recommendation is the first on this
// release. A copy of an arbitrary recommendation is not such a record.
// "no-witnessed-promise" says nothing about what the requester chose privately.
// Decisions use only evidence the checker had before the day began.
export function promiseEvidence(
  thread: PromiseThread,
  records: readonly PromiseRecord[],
  beforeDay: number,
): Exclude<PromiseReading["verdict"], "possible-breach"> {
  const { verdict } = promiseReading(thread, records, [], beforeDay);
  return verdict === "possible-breach" ? "unknown" : verdict;
}

export function promiseReading(
  thread: PromiseThread,
  records: readonly PromiseRecord[],
  observations: readonly (PromiseClaim | PromiseUnsent)[],
  beforeDay: number,
): PromiseReading {
  const { checker, requester, release, request } = thread;
  if (!date(beforeDay) || checker === requester || ![checker, requester, release, request].every(valid))
    throw Error("Invalid promise thread");
  const matches = (r: PromiseThread & { day: number }) =>
    r.checker === checker &&
    r.requester === requester &&
    r.release === release &&
    r.request === request &&
    date(r.day) &&
    r.day < beforeDay;
  const dates = new Map<PromiseRecord["kind"], number>();
  let heard = Infinity;
  let conflict = false;
  for (const r of records) {
    // Reject a copied report even if a caller changed its discriminant.
    if (!matches(r) || "from" in r || "sent" in r) continue;
    if (r.kind === "first-check-dispatch") {
      if (r.to !== requester) continue;
    } else {
      if (r.kind !== "promise" && r.kind !== "first-recommendation" && r.kind !== "check-receipt") continue;
      if (r.to !== checker || !date(r.delivered) || r.delivered >= beforeDay || r.delivered <= r.day) continue;
      if (r.kind === "promise") heard = Math.min(heard, r.delivered);
    }
    if (dates.has(r.kind) && dates.get(r.kind) !== r.day) conflict = true;
    dates.set(r.kind, r.day);
  }
  const unknown = { verdict: "unknown", source: "none", confidence: "none" } as const;
  if (!dates.has("promise")) return { ...unknown, verdict: "no-witnessed-promise" };
  const first = dates.get("first-recommendation");
  const sent = dates.get("first-check-dispatch");
  const received = dates.get("check-receipt");
  if (conflict || (sent && received && received <= sent)) return unknown;

  let unsent = 0;
  const reports = new Set<number>();
  for (const r of observations) {
    if (!matches(r)) continue;
    if (r.kind === "still-unsent" && r.observer === checker) unsent = Math.max(unsent, r.day);
    if (
      r.kind === "claim" &&
      r.to === checker &&
      valid(r.from) &&
      r.from !== checker &&
      r.from !== requester &&
      r.day > heard &&
      date(r.sent) &&
      r.sent >= r.day &&
      date(r.delivered) &&
      r.delivered > r.sent &&
      r.delivered < beforeDay
    )
      reports.add(r.day);
  }
  if ((sent && unsent >= sent) || (received && unsent >= received)) return unknown;
  if (first) {
    if (first <= heard) return unknown;
    if (sent && first < sent) return { verdict: "broken", source: "direct", confidence: "confirmed" };
    if (received && heard < received && received < first)
      return { verdict: "kept", source: "direct", confidence: "confirmed" };
    return unknown;
  }
  // The checker must know the result was unsent after the alleged act.
  // Multiple copies or sources cannot increase confidence.
  const [alleged] = reports;
  if (reports.size === 1 && alleged < (sent ?? unsent))
    return { verdict: "possible-breach", source: "hearsay", confidence: "tentative" };
  return unknown;
}
