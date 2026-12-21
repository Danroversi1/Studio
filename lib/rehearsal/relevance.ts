import type { Pressure } from "./types";

const stop = new Set(
  (
    "about after again against all and any are before being between both but can claim claims claimed could day " +
    "does each every evidence first for from had has have how into its just make more most must new news " +
    "now one other our out over people report reports said says should some than that the their them then " +
    "there they this through time under was what when where whether which while who why will with would year years"
  ).split(" "),
);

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

// Only narrow equivalences. Leave safety and security, AI and AGI,
// announcements and demonstrations distinct.
// Each family contributes at most one hit, even if several forms occur.
const forms = new Map<string, string>();
for (const family of [
  "lab laboratory",
  "microchip semiconductor",
  "release released releasing launch launched launching deploy deployed deploying deployment rollout",
  "replicate replicated replicating replication reproduce reproduced reproducing reproduction",
  "verify verified verifying verification",
  "test tested testing",
  "monitor monitored monitoring",
  "evaluate evaluated evaluating evaluation",
  "audit audited auditing",
  "regulator regulatory",
  "journalist reporter",
  "misidentify misidentified misidentification",
  "misattribute misattributed misattribution",
  "leak leaked leaking",
  "publish published publishing publication",
  "disclose disclosed disclosure",
  "manufacture manufactured manufacturing",
]) {
  const [key, ...variants] = family.split(" ");
  for (const variant of variants) forms.set(variant, key);
}

const phrases: [RegExp, string][] = [
  [/\b(?:computer|silicon) chips?\b/g, "microchip"],
  [/\b(?:wrongly|falsely|incorrectly) (?:named|identified)\b/g, "misidentify"],
  [/\b(?:job cuts?|lay-offs?|laid off)\b/g, "layoff"],
  [/\broll(?:ed|s|ing)? out\b/g, "release"],
];

function wording(text: string, related: boolean) {
  let normalized = text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\bartificial general intelligence\b/g, "agi")
    .replace(/\bartificial intelligence\b/g, "ai");
  const display = new Map<string, string>();
  if (related) {
    for (const [pattern, key] of phrases)
      normalized = normalized.replace(pattern, (phrase) => {
        display.set(key, phrase);
        return key;
      });
  }
  const found = new Map<string, string>();
  for (const word of normalized.match(/[\p{L}\p{N}]+/gu) ?? []) {
    if ((word.length < 3 && word !== "ai") || !/\p{L}/u.test(word) || stop.has(word)) continue;
    const key =
      word.length >= 4 && !/(ss|us|is|ics)$/.test(word) ? word.replace(/ies$/, "y").replace(/s$/, "") : word;
    found.set(related ? (forms.get(key) ?? key) : key, display.get(word) ?? word);
  }
  return found;
}

// A process, an institution or a generic word like "open" (an open
// question versus open source) cannot bridge a concern to a personal rule.
const broad = new Set(
  (
    "ai model system technology company lab industry public release replicate verify monitor evaluate audit " +
    "publish manufacture regulator open source human change work future still right wrong give own find hold " +
    "not only through they may its take decision question answer issue"
  ).split(" "),
);
const specific = (key: string) => !genericSubjects.has(key) && !broad.has(key);

function scope(text: string, test = "") {
  const full = text + " " + test;
  return {
    announced: /\b(?:announc(?:e|es|ed|ing|ements?)|declar(?:e|es|ed|ing|ations?))\b/i.test(text),
    claimed: /\bclaim\w*/i.test(text),
    numbers: [...new Set(full.match(/\d+(?:\.\d+)?/g) ?? [])].sort().join(","),
    limits: yearLimits(full),
  };
}

function compatible(wanted: ReturnType<typeof scope>, actual: ReturnType<typeof scope>) {
  if (wanted.announced !== actual.announced) return false;
  // A "claimed breakthrough" can still be tested by an independent report.
  if (actual.claimed && !wanted.claimed && !wanted.announced) return false;
  if (wanted.numbers && actual.numbers && wanted.numbers !== actual.numbers) return false;
  return !wanted.limits.some((a) => actual.limits.some((b) => a.year === b.year && a.later !== b.later));
}

export function compatibleReport(c: Pick<Pressure, "title" | "test">, headline: string) {
  return compatible(scope(c.title, c.test), scope(headline));
}

// A headline may direct attention, never settle a question or assign a feeling.
// Try literal matches first. In the second pass, a single personal rule can
// supply two more details, but only about a subject the headline and the
// concern (or linked stake) independently name. Never stitch rules together.
export function reportMatcher(
  concern: Pick<Pressure, "title" | "test">,
  stake: string | undefined,
  rules: string[],
) {
  const passes = [false, true].map((related) => {
    // A matching word in an unrelated stake must never satisfy a subject
    // check for the title or vice versa.
    const candidates = [
      { label: "concern", text: concern.title, test: concern.test },
      { label: "linked stake", text: stake ?? "", test: "" },
    ].map(({ label, text, test }) => {
      const keys = [...wording(text, related).keys()];
      const explicit = keys.filter((k) => k === "ai" || k === "agi");
      const subjects = explicit.length ? explicit : keys.filter((k) => !genericSubjects.has(k));
      return {
        label,
        keys,
        subjects,
        testKeys: [...wording(test, related).keys()],
        scope: scope(text, test),
      };
    });
    const triggers = rules.map((text) => ({ words: wording(text, related), scope: scope(text) }));
    return { related, candidates, triggers };
  });

  return (headline: string) => {
    const actual = scope(headline);
    for (const { related, candidates, triggers } of passes) {
      const words = wording(headline, related);
      if (words.size < 3) continue;
      for (const field of candidates) {
        if (!field.subjects.some((k) => words.has(k)) || !compatible(field.scope, actual)) continue;
        const hits = field.keys.filter((k) => words.has(k));
        const test = field.testKeys.filter((k) => words.has(k));
        if (related && !hits.some(specific)) continue;
        const matched = new Set([...hits, ...test]);
        const sources = [field.label];
        if (matched.size > hits.length) sources.push("resolution test");
        if (hits.length < 2 && test.length < 2 && !related) continue;
        if (matched.size < 3) {
          const anchors = related ? hits.filter(specific) : [...matched];
          for (const trigger of triggers) {
            if (!anchors.some((k) => trigger.words.has(k))) continue;
            if (!compatible(trigger.scope, actual) || !compatible(field.scope, trigger.scope)) continue;
            if (["ai", "agi"].some((k) => trigger.words.has(k) && !words.has(k))) continue;
            const extra = [...trigger.words.keys()].filter((k) => words.has(k) && !matched.has(k));
            if (matched.size + extra.length < 3) continue;
            for (const key of extra.slice(0, 3 - matched.size)) matched.add(key);
            sources.push("reaction rule");
            break;
          }
        }
        if (matched.size >= 3) {
          // Only quote the headline, never fragments from a private rule.
          const label = related ? "Possible match · related wording" : "Possible match";
          return (
            label + " · " + sources.join(" + ") + " · " + [...matched].map((k) => words.get(k)).join(", ")
          );
        }
      }
    }
  };
}
