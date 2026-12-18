import { realDateOf, reachOf } from "../knowledge/timeline";
import type { CastRole } from "./roles";
import { dimensions, type Relationship } from "./relationships";
import type { Point } from "../ticker/sources";

export type Cue = {
  revealTo?: string;
  id: string;
  date: string;
  source: string;
  title: string;
  kind: "Event" | "Report" | "Market";
};
export type Reaction = { character_id: string; when_text: string; tend_text: string | null };
export type Signals = {
  marketNotes?: { series: string; character: string; body: string; weight: number; meaning: string }[];
  through: string;
  items: Cue[];
  films: { id: string; name: string }[];
  rules: Reaction[];
};
export function sharedThrough(anchor: string, day: number, a: CastRole | null, b: CastRole | null) {
  return realDateOf(Math.min(day, reachOf(a, null, day), reachOf(b, null, day)), anchor);
}
export function move(points: Point[], through: string) {
  const current = points.find((p) => p.day === through);
  const prior = points.find((p) => p.day === realDateOf(0, through));
  if (
    !current ||
    !prior ||
    ![prior.value, current.value].every((v) => Number.isFinite(v) && v >= 0 && v <= 100)
  )
    return null;
  const delta = Math.round((current.value - prior.value) * 10) / 10;
  if (!delta) return null;
  return {
    delta,
    label: `${prior.value}% → ${current.value}% (${delta > 0 ? "+" : ""}${delta} percentage points)`,
  };
}
const stop = new Set(
  "their there would about where which those these under other against after before every while through because being first could should people wants seems without comes thinks makes world someone something".split(
    " ",
  ),
);
const words = (s: string) =>
  new Set(
    (s.toLowerCase().match(/[\p{L}\d]+/gu) ?? []).filter(
      (w) => (w.length >= 5 || ["ai", "agi", "gpu"].includes(w)) && !stop.has(w),
    ),
  );
// A writing suggestion, never a scored appraisal or a claim about cause.
export function matchRule(rules: Reaction[], who: string, title: string) {
  const keys = words(title);
  return rules
    .filter((r) => r.character_id === who)
    .map((r) => ({ rule: r, terms: [...words(r.when_text)].filter((w) => keys.has(w)) }))
    .filter((x) => x.terms.length >= 2)
    .sort((a, b) => b.terms.length - a.terms.length)[0];
}
export function decision(a: string, b: string, left?: Relationship, right?: Relationship) {
  const fallback = `${a} and ${b} have one minute to agree on a public response. Who will put their name on it?`;
  if (!left || !right) return { question: fallback, why: "Try a joint decision under time pressure." };
  const gap = dimensions
    .map((k) => ({ k, d: left[k] - right[k] }))
    .sort((x, y) => Math.abs(y.d) - Math.abs(x.d))[0];
  if (!gap.d) return { question: fallback, why: "Both directions have the same scores." };
  const [high, low] = gap.d > 0 ? [a, b] : [b, a];
  const question = {
    trust: `${high} asks ${low} to sign a joint statement before the evidence is in. What would make them agree?`,
    respect: `${high} asks ${low} to present their findings together. Who gets the final word?`,
    affection: `${high} can protect ${low} by taking responsibility in public. Will ${low} let them?`,
    resentment: `${low} asks ${high} to share credit for the response. What does ${high} want in return?`,
  }[gap.k];
  return {
    question,
    why: `Largest gap in ${gap.k} · ${a} → ${b} ${left[gap.k]} · ${b} → ${a} ${right[gap.k]}`,
  };
}
export function stage(items: Cue[], question: string, revealId?: string) {
  if (items.some((i) => i.revealTo && i.id !== revealId)) return "";
  return [
    ...items.map(
      (i) =>
        (i.revealTo ? `In this take, ${i.revealTo} learns this now. ` : "") +
        (i.kind === "Event"
          ? `Day ${i.date} event involving ${i.source}: ${i.title}`
          : i.kind === "Market"
            ? `${i.source} Yes price on ${i.date} (traders’ expectations only): ${i.title}`
            : `They see a report from ${i.source} dated ${i.date}: “${i.title}”`),
    ),
    ...(items.length > 1
      ? [
          items.every((i) => i.kind !== "Event" && i.date === items[0].date)
            ? "Same day, order unknown. Do not assume a causal link."
            : "Do not assume a causal link.",
        ]
      : []),
    question,
  ].join("\n");
}
