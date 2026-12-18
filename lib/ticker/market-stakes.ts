import type { MarketSource } from "./sources";

export type Contract = {
  id: string;
  adapter: MarketSource;
  ref: string;
  question: string;
  deadline: string;
  url: string;
  film: string;
  local: boolean;
  paused: boolean;
};
export type Stake = {
  id: string;
  character_id: string;
  body: string;
  day: number;
  weight: number;
  name: string;
};
export const relations = {
  yes: "Yes means this future happens",
  no: "No means this future happens",
  context: "Related context only",
};
export type Relation = keyof typeof relations;
export type LinkRow = {
  ended_day: number | null;
  id: string;
  series_id: string;
  stake_id: string;
  relation: Relation;
  day: number;
  question: string;
  deadline: string;
};

export function library(rows: Contract[]) {
  const unique = new Map<string, Contract>();
  for (const m of rows) {
    if (!m.local && m.paused) continue;
    const key = m.adapter + ":" + m.ref;
    if (m.local || !unique.has(key)) unique.set(key, m);
  }
  return [...unique.values()];
}

const words = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const generic = new Set(
  "will the this that from before after have with into than does would happen more less year".split(" "),
);
// Rank candidates only. Matching terms cannot establish a contract's resolution conditions.
export function candidate(stake: string, question: string) {
  const a = words(stake),
    b = new Set(words(question));
  const shared = [
    ...new Set(a.filter((w) => b.has(w) && w.length >= 3 && !generic.has(w) && !/^[0-9]+$/.test(w))),
  ];
  const numbers = (s: string) => s.match(/\d+(?:\.\d+)?/g)?.join(",") ?? "";
  const left = numbers(stake),
    right = numbers(question);
  const announcement = (s: string) => /\b(announc\w*|declar\w*|claim\w*)\b/i.test(s);
  const warnings = [];
  if (left && right && left !== right) warnings.push("Check dates and thresholds");
  if (announcement(stake) !== announcement(question))
    warnings.push("An announcement may differ from the event");
  return { shared, warning: warnings.join(" · "), score: shared.length };
}

// Return only messages intended for the director, never raw database details.
export function linkError(error: { code: string; message: string }): string {
  if (error.code === "42501" || error.code === "PT404")
    return "Check that you still have director access to this film.";
  if (error.code === "23505" || error.message === "Link changed")
    return "This link changed elsewhere. Check the latest approval before trying again.";
  if (error.message === "Day changed") return "The story day changed. Review the new day before approving.";
  if (error.message === "Stake changed") return "This stake is no longer available. Choose an active stake.";
  if (error.message === "Market changed")
    return "The market changed or is no longer active. Check its question, deadline and status.";
  return "Couldn’t confirm the change. Check the library before trying again.";
}
export function currentLink(
  link: LinkRow,
  m: Pick<Contract, "id" | "question" | "deadline" | "paused">,
  stake: Pick<Stake, "id" | "day">,
  day: number,
) {
  return (
    !m.paused &&
    m.id === link.series_id &&
    stake.id === link.stake_id &&
    stake.day <= link.day &&
    link.day <= day &&
    (link.ended_day == null || day < link.ended_day) &&
    m.question === link.question &&
    m.deadline === link.deadline
  );
}
