import type { Run, Step } from "./types";
import { answered, feedbackKind } from "./silence";

export type ExchangeReceipt = {
  id: string;
  actor: string;
  request: string;
  day: number;
  actionDay: number;
  kind: "silence" | "ask" | "discovery" | "checked";
  text: string;
};

// Test the first threshold crossing, even in the control which omits a
// receipt. Changing stress tomorrow cannot generate the same alert twice.
function firstAlert(rows: Step[], day: number, sent: number, wait: (s: Step) => number) {
  if (day - sent > 3) return false;
  for (let d = sent + 1; d <= day; d++) {
    const s = rows.find((row) => row.day === d);
    if (!s) return false;
    if (d - sent >= wait(s)) return d === day;
  }
  return false;
}

// End of day, after deliveries. A sent request starts the clock. Whether
// anyone else received it, read it or took action cannot affect that clock.
export function exchangeReceipts(
  path: Run,
  names: Map<string, string>,
  day: number,
  wait: (step: Step) => number = () => 3,
): ExchangeReceipt[] {
  const history = new Map<string, Step[]>();
  const reports = new Map<string, { actor: string; day: number; version: string }>();
  for (const step of path.steps) {
    if (step.day > day) continue;
    const rows = history.get(step.actor) ?? [];
    rows.push(step);
    history.set(step.actor, rows);
    const { cue } = step;
    // Bind an incoming copy to its exact report edition. Never match on
    // title, subject, text similarity or what another person privately did.
    if (cue?.type === "Report" && cue.id.trim()) {
      const key = JSON.stringify(["request", step.actor, step.day, cue.id]);
      reports.set(key, { actor: step.actor, day: step.day, version: cue.id });
    }
  }

  const receipts = new Map<string, ExchangeReceipt>();
  for (const [actor, rows] of history) {
    if (!rows.some((s) => s.day === day)) continue;
    // One later copy can relate to several earlier private decisions. The
    // inbox retains the actual evidence. If the connection is ambiguous,
    // never turn that single arrival into multiple learning opportunities.
    const discoveries = new Map<string, string | null>();
    for (const row of rows) {
      const { day: actionDay, dispatch, answer } = row;
      const action = dispatch ?? answer;
      if (!action?.request || actionDay >= day) continue;
      const { request, kind } = action;
      const add = (event: ExchangeReceipt["kind"], text: string) => {
        const id = JSON.stringify(["exchange", actor, request, actionDay, event]);
        receipts.set(id, { id, actor, request, day, actionDay, kind: event, text });
        return id;
      };

      if (kind === "hold" || kind === "audit") {
        if (day === actionDay + 1)
          add(
            "checked",
            kind === "hold"
              ? "Yesterday I put my work on hold to check the comparison."
              : "Yesterday I used my time to check the test conditions privately.",
          );
        continue;
      }

      if (kind === "share" || kind === "challenge" || kind === "ask") {
        const asking = kind === "ask";
        const other = asking ? answer?.sender : dispatch?.recipient;
        if (!other || other === actor) continue;
        const name = names.get(other) ?? "the other person";
        const replies = rows.filter((s) => answered(row, s));
        if (replies.length) {
          // A late reply is new evidence. Never revise the earlier receipt.
          const requests = replies.filter((s) => feedbackKind(row, s) === "ask");
          if (!asking && requests.length && requests.every((s) => s.day === day))
            add("ask", name + " asked me for a second example.");
        } else if (firstAlert(rows, day, actionDay, wait)) {
          const act = asking ? "asking for a second example" : "sending the comparison";
          const elapsed = ["", "One day", "Two days", "Three days"][day - actionDay];
          add("silence", elapsed + " after " + act + ", I have received no answer from " + name + ".");
        }
        continue;
      }

      // A private decision alone yields no external evidence. An independent
      // copy establishes only that it reached this person through another route.
      const original = reports.get(request);
      if (!original || original.day >= actionDay || original.actor !== (answer?.sender ?? actor)) continue;
      // An earlier copy from a different source can predate this act.
      // A retransmission of the very same letter is never new evidence.
      const copies = rows.filter(
        (s) =>
          s.day > actionDay &&
          s.inbox?.some((m) => {
            const source = reports.get(m.request);
            return (
              source?.version === original.version &&
              source.actor === m.sender &&
              m.sender !== actor &&
              m.sender !== original.actor &&
              source.day < m.sent &&
              m.sent < s.day &&
              !rows.some(
                (prior) =>
                  prior.day < s.day &&
                  prior.inbox?.some(
                    (old) =>
                      old.sender === m.sender &&
                      old.request === m.request &&
                      source.day < old.sent &&
                      old.sent < prior.day,
                  ),
              )
            );
          }),
      );
      if (copies.length && copies.every((s) => s.day === day)) {
        const previous = discoveries.get(original.version);
        if (previous !== undefined) {
          if (previous) receipts.delete(previous);
          discoveries.set(original.version, null);
          continue;
        }
        discoveries.set(
          original.version,
          add("discovery", "I received a separate copy of the comparison for the same report."),
        );
      }
    }
  }
  return [...receipts.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
