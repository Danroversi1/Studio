// Private director display only. Names are dated presentation data. They never
// enter the matcher, the undo key, or a character's knowledge.
import type { Discovery } from "./market-discovery";
import { scopedMarkets } from "./scoped-markets";

export type ConflictName = {
  film: string;
  ref: string;
  observed: number;
  recorded: number;
  name: string;
};

function title(names: readonly ConflictName[], film: string, ref: string, day: number) {
  const visible = names.filter(
    (n) =>
      n.film === film &&
      n.ref === ref &&
      Number.isSafeInteger(n.observed) &&
      n.observed > 0 &&
      n.observed <= day &&
      Number.isSafeInteger(n.recorded) &&
      n.recorded > 0 &&
      n.recorded <= day,
  );
  const latest = Math.max(0, ...visible.map((n) => n.observed));
  const matches = new Set(visible.filter((n) => n.observed === latest).map((n) => n.name.trim()));
  // Keep an ambiguous or missing title identifiable without guessing.
  return matches.size === 1 ? [...matches][0] || ref : ref;
}

// Render messages as plain text. Use the original entry IDs for controls.
export function marketLog(input: Discovery, through: number, names: readonly ConflictName[]) {
  const { history } = scopedMarkets(input, through);
  const undone = new Map<string, { day: number; observed: number; label: string }>();
  return history.map(({ day, market, action, reason, conflicts, entry, undoOf }) => {
    const titles = conflicts.map((ref) => title(names, input.film, ref, day));
    const label = titles
      .map((t, i) => (titles.indexOf(t) === titles.lastIndexOf(t) ? t : t + " (" + conflicts[i] + ")"))
      .join(", ");
    let message = reason;
    if (undoOf) {
      const command = input.commands?.find(
        (c) =>
          c.film === input.film &&
          c.market === market &&
          c.type === "undo" &&
          c.entry === undoOf &&
          Math.max(c.recorded, c.observed) === day,
      );
      undone.set(market, { day, observed: command?.observed ?? day, label });
      message =
        "Undo stops this market for " + label + " from today. Earlier days and mood changes stay unchanged.";
    } else if (action === "add") {
      const prior = undone.get(market);
      // Only the first re-entry can be attributed to a new conflict. A
      // director may instead have lifted the earlier restriction explicitly.
      undone.delete(market);
      const reset =
        prior &&
        input.commands?.some(
          (c) =>
            c.film === input.film &&
            c.market === market &&
            (c.type === "auto" || c.type === "pin") &&
            c.observed > prior.observed &&
            Math.max(c.observed, c.recorded) <= day,
        );
      if (reason === "director pin") message = "Pinned by the director.";
      else if (prior && !reset)
        message =
          "Market returned for " +
          label +
          ". The Day " +
          prior.day +
          " undo still applies to " +
          prior.label +
          ".";
      else message = "Tracking this market for " + label + ".";
    }
    return { day, market, action, entry, conflicts: titles, message };
  });
}
