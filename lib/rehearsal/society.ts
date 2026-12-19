import type { Actor, Experiment, Exposure, Seed, Survey } from "./types";

type Theme = Experiment["theme"];

// Narrow phrases for the optional cast suggestion. A server job, a GPU price or
// the energy bill for a data centre says little about a household survey.
const phrases: Record<Theme, RegExp[]> = {
  jobs: [
    /\b(?:unemployment|layoffs?|laid off|job (?:loss(?:es)?|security|insecurity|cuts?|displacement))\b/,
    /\b(?:lose|losing|lost|keep|find|finding) (?:a|my|our|their|her|his) jobs?\b/,
    /\b(?:take|taking|replace|replacing) (?:our|my|their|her|his|people's) jobs?\b/,
    /\b(?:replace|replacing|displace|displacing) (?:human )?workers\b/,
  ],
  prices: [
    /\b(?:consumer|food|grocery|gas|household) prices?\b/,
    /\b(?:(?:consumer|food|price|annual) inflation|inflation expectations?|cost of living)\b/,
  ],
  affordability: [
    /\b(?:make|making) ends meet\b/,
    /\bpay(?:ing)? (?:the |my |our |their |her |his )?(?:rent|mortgage|household bills)\b/,
    /\bafford(?:ing)? (?:a home|housing|groceries|food|rent|childcare)\b/,
    /\b(?:miss|missing) (?:a )?(?:loan|mortgage|debt) payment\b/,
  ],
  wellbeing: [
    /\b(?:family|personal|household) finances\b/,
    /\bfinancial (?:security|well being|wellbeing|insecurity)\b/,
    /\b(?:consumer (?:confidence|sentiment)|financially (?:better|worse) off)\b/,
  ],
};
const themes = Object.keys(phrases) as Theme[];

export function relatedTheme(actor: Actor): { theme: Theme; title: string } | undefined {
  let match: ReturnType<typeof relatedTheme>;
  for (const concern of actor.concerns) {
    if (!(concern.intensity > 0)) continue;
    for (const title of [concern.title, concern.stake]) {
      if (!title) continue;
      const text = title
        .toLowerCase()
        .replaceAll("’", "'")
        .replace(/[\s-]+/g, " ");
      for (const theme of themes) {
        if (!phrases[theme].some((pattern) => pattern.test(text))) continue;
        if (match && match.theme !== theme) return undefined;
        match ??= { theme, title };
      }
    }
  }
  return match;
}

function valid(plan: Experiment) {
  return (
    typeof plan.actor === "string" &&
    !!plan.actor.trim() &&
    (plan.region === "US" || plan.region === "EU") &&
    themes.includes(plan.theme) &&
    [1, 2, 3].includes(plan.strength)
  );
}

// A second assignment for the same person is ambiguous, even in a different
// region. No averaging or implicit preference based on order.
export function societyPlan(seed: Seed, input?: Experiment | Experiment[]) {
  const result = new Map<string, Experiment>();
  const cast = new Set(seed.actors.map((a) => a.id));
  const seen = new Set<string>();
  for (const plan of Array.isArray(input) ? input : [input]) {
    if (!plan || !cast.has(plan.actor)) continue;
    if (seen.has(plan.actor)) {
      result.delete(plan.actor);
      continue;
    }
    seen.add(plan.actor);
    if (valid(plan) && seed.regions.includes(plan.region)) result.set(plan.actor, { ...plan });
  }
  return result;
}

// Only called by a director action. Preserve explicit choices, including their
// region and sensitivity. Never infer nationality from a person's words.
export function relatedExperiments(
  seed: Seed,
  region: Experiment["region"],
  strength: Experiment["strength"],
  current: Experiment[] = [],
): Experiment[] {
  const result = societyPlan(seed, current);
  const assigned = new Set(current.map((p) => p?.actor));
  if (seed.regions.includes(region)) {
    for (const actor of seed.actors) {
      if (assigned.has(actor.id)) continue;
      const match = relatedTheme(actor);
      if (!match) continue;
      const plan = { actor: actor.id, region, theme: match.theme, strength };
      if (valid(plan)) result.set(actor.id, plan);
    }
  }
  return [...result.values()];
}

function date(value: string | null): number {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
  const t = Date.parse(value);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === value ? t : NaN;
}

// This shifts the quiet recovery target only. The backdrop already checks
// survey periods. Recheck availability against this person's own date here.
export function societyShift(
  exposure: Exposure | undefined,
  plan: Experiment | undefined,
  quiet: boolean,
  today: string,
): { survey?: Survey; shift: number } {
  if (
    !quiet ||
    !plan ||
    !valid(plan) ||
    !exposure ||
    exposure.actor !== plan.actor ||
    !Number.isInteger(exposure.day) ||
    exposure.day < 2
  )
    return { shift: 0 };
  const cutoff = date(exposure.through);
  if (!(cutoff <= date(today))) return { shift: 0 };
  if (!Array.isArray(exposure.surveys)) return { shift: 0 };
  const matching = exposure.surveys.filter((s) => s?.region === plan.region && s.theme === plan.theme);
  if (matching.length !== 1) return { shift: 0 };
  const survey = matching[0];
  const age = (cutoff - date(survey.date)) / 86_400_000;
  if (
    !(age >= 0 && age <= 92) ||
    typeof survey.source !== "string" ||
    !survey.source.trim() ||
    (survey.trend !== "better" && survey.trend !== "worse")
  )
    return { shift: 0 };
  return { survey, shift: survey.trend === "worse" ? plan.strength : -plan.strength };
}
