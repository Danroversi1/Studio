import type { Pressure } from "./types";

const stop = new Set(
  (
    "about after again against all and any are before being between both but can claim claims claimed could day " +
    "does each every evidence first for from had has have how into its just make more most must new news " +
    "now one other our out over people report reports said says should some than that the their them then " +
    "there they this through time under was what when where whether which while who why will with would year years"
  ).split(" "),
);

// Only narrow equivalences. An AGI claim, for instance, must not become a general AI match.
function terms(text: string) {
  const words =
    text
      .normalize("NFKC")
      .toLowerCase()
      .replace(/\bartificial general intelligence\b/g, "agi")
      .replace(/\bartificial intelligence\b/g, "ai")
      .match(/[\p{L}\p{N}]+/gu) ?? [];
  const found = new Map<string, string>();
  for (const word of words) {
    if ((word.length < 3 && word !== "ai") || !/\p{L}/u.test(word) || stop.has(word)) continue;
    const key =
      word.length >= 4 && !/(ss|us|is|ics)$/.test(word) ? word.replace(/ies$/, "y").replace(/s$/, "") : word;
    found.set(key, word);
  }
  return found;
}

// A method or result cannot identify what was tested. For example, two
// different technologies may both claim an independently reproduced result.
const genericSubjects = new Set(
  "breakthrough result claim independent team test testing review performance production conditions condition process finding proof evidence prove deliver promise".split(
    " ",
  ),
);

// A four-digit year can describe opposite windows even when the digits match.
function yearLimits(text: string) {
  return Array.from(text.matchAll(/\b(before|by|after)\s+(\d{4})\b/gi), ([, word, year]) => ({
    year,
    later: word.toLowerCase() === "after",
  }));
}

// A headline may direct attention, never settle a question or assign a feeling.
// Require two terms in a single authored field and a distinct third term.
// A test can supply detail, but at least one subject term must come from the concern or stake.
// A rule can corroborate the concern, but cannot nominate an unrelated one.
export function reportMatcher(
  concern: Pick<Pressure, "title" | "test">,
  stake: string | undefined,
  rules: string[],
) {
  const numbers = (s: string) => [...new Set(s.match(/\d+(?:\.\d+)?/g) ?? [])].sort().join(",");
  const announces = (s: string) =>
    /\b(?:announc(?:e|es|ed|ing|ements?)|declar(?:e|es|ed|ing|ations?))\b/i.test(s);
  const claims = (s: string) => /\bclaim\w*/i.test(s);
  // Evaluate title and stake separately. A matching word in an unrelated
  // stake must never satisfy a subject check for the title or vice versa.
  const candidates = [
    { label: "concern", text: concern.title, test: concern.test },
    { label: "linked stake", text: stake ?? "", test: "" },
  ].map(({ label, text, test }) => {
    const keys = [...terms(text).keys()];
    const explicit = keys.filter((k) => k === "ai" || k === "agi");
    const subjects = explicit.length ? explicit : keys.filter((k) => !genericSubjects.has(k));
    return {
      label,
      keys,
      subjects,
      testKeys: [...terms(test).keys()],
      announced: announces(text),
      claimed: claims(text),
      limits: yearLimits(text + " " + test),
      expected: numbers(text + " " + test),
    };
  });
  const triggers = rules.map(terms);
  return (headline: string) => {
    const words = terms(headline);
    if (words.size < 3) return;
    const actual = numbers(headline);
    const limits = yearLimits(headline);
    for (const field of candidates) {
      if (!field.subjects.some((k) => words.has(k))) continue;
      if (announces(headline) !== field.announced) continue;
      // A "claimed breakthrough" can still be tested by an independent report.
      if (claims(headline) && !field.claimed && !field.announced) continue;
      if (field.expected && actual && field.expected !== actual) continue;
      if (field.limits.some((a) => limits.some((b) => a.year === b.year && a.later !== b.later))) continue;
      const hits = field.keys.filter((k) => words.has(k));
      const test = field.testKeys.filter((k) => words.has(k));
      if (hits.length < 2 && test.length < 2) continue;
      const matched = new Set([...hits, ...test]);
      const sources = [field.label];
      if (matched.size > hits.length) sources.push("resolution test");
      if (matched.size === 2) {
        for (const trigger of triggers) {
          if (![...matched].some((k) => trigger.has(k))) continue;
          const extra = [...trigger.keys()].find((k) => words.has(k) && !matched.has(k));
          if (!extra) continue;
          matched.add(extra);
          sources.push("reaction rule");
          break;
        }
      }
      if (matched.size >= 3)
        return (
          "Possible match · " + sources.join(" + ") + " · " + [...matched].map((k) => words.get(k)).join(", ")
        );
    }
  };
}
