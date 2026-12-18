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
  const differentNumbers = numbers(stake) !== numbers(question);
  const announcement = (s: string) => /\b(announc\w*|declar\w*|claim\w*)\b/i.test(s);
  const warning = differentNumbers
    ? "Check dates and thresholds"
    : announcement(stake) !== announcement(question)
      ? "An announcement may differ from the event"
      : "";
  return { shared, warning, score: warning ? 0 : shared.length };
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
    m.question === link.question &&
    m.deadline === link.deadline
  );
}
