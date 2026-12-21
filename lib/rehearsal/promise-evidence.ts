// Offline only. One undertaking to wait for a specific independent check.
export type PromiseThread = { checker: string; requester: string; release: string; request: string };

// day is the independently established event date. Only the checker's own
// first dispatch needs no delivery record. A receipt proves the requester
// received the completed check, never just a comparison or "I'm on it".
export type PromiseRecord = PromiseThread & { day: number; to: string } & (
  | { kind: "promise" | "first-recommendation" | "check-receipt"; delivered: number }
  | { kind: "first-check-dispatch" }
);

const date = (n: number) => Number.isSafeInteger(n) && n > 0;

// An upstream record must establish that a recommendation is the first on this
// release. A copy of an arbitrary recommendation is not such a record.
// "no-witnessed-promise" says nothing about what the requester chose privately.
// The outcome is private to the checker. Decisions may use yesterday's
// evidence only. Silence and the date of a later copy cannot prove a breach.
export function promiseEvidence(
  thread: PromiseThread,
  records: readonly PromiseRecord[],
  beforeDay: number,
): "no-witnessed-promise" | "unknown" | "kept" | "broken" {
  const { checker, requester, release, request } = thread;
  const valid = (id: string) => typeof id === "string" && id.trim() !== "";
  if (!date(beforeDay) || checker === requester || ![checker, requester, release, request].every(valid))
    throw Error("Invalid promise thread");
  const dates = new Map<PromiseRecord["kind"], number>();
  let heard = Infinity;
  let conflict = false;
  for (const r of records) {
    if (
      r.checker !== checker ||
      r.requester !== requester ||
      r.release !== release ||
      r.request !== request ||
      !date(r.day) ||
      r.day >= beforeDay
    )
      continue;
    if (r.kind === "first-check-dispatch") {
      if (r.to !== requester) continue;
    } else {
      if (r.to !== checker || !date(r.delivered) || r.delivered >= beforeDay || r.delivered <= r.day) continue;
      if (r.kind === "promise") heard = Math.min(heard, r.delivered);
    }
    if (dates.has(r.kind) && dates.get(r.kind) !== r.day) conflict = true;
    dates.set(r.kind, r.day);
  }
  if (!dates.has("promise")) return "no-witnessed-promise";
  const first = dates.get("first-recommendation");
  const sent = dates.get("first-check-dispatch");
  const received = dates.get("check-receipt");
  if (conflict || !first || first <= heard) return "unknown";
  if (sent && received && received <= sent) return "unknown";
  if (sent && first < sent) return "broken";
  if (received && heard < received && received < first) return "kept";
  return "unknown";
}
