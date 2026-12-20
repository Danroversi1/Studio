// Only catalogue phrases can leave this module. A current concern and a separate
// character rule must point to the same angle. Never copy names, notes or excerpts.
import { concernsAt, type Entry } from "../characters/concerns";
import { mentions } from "./select";

const angles = [
  {
    subject: /\b(tests?|testing|experiments?|evaluation)\b/i,
    detail: /\b(competing explanations|alternatives?|falsification|disprove|wrong|replication)\b/i,
    rule: /\b(falsification|disprove|alternative explanations?|counterevidence)\b/i,
    phrases: ["AI evaluation awareness", "AI benchmark contamination"],
  },
  {
    subject: /\b(attribution|actors?|perpetrators?)\b/i,
    detail: /\b(retaliation|escalation|retaliate|escalate)\b/i,
    rule: /\b(attribution|suspects?|investigat(?:or|ion))\b/i,
    phrases: ["disinformation attribution", "deepfake evidence"],
  },
  {
    subject: /\b(briefs?|briefing|advises?)\b/i,
    detail: /\b(president|cabinet|minister|government)\b/i,
    rule: /\b(geopolitical|national security|technological competition|strategic advantage)\b/i,
    phrases: ["AI chip export controls", "US China AI competition"],
  },
  {
    subject: /\b(sentence|essay|writing|published|author)\b/i,
    detail: /\b(certainty|uncertainty|caveats?|qualifications?)\b/i,
    rule: /\b(framing|narratives?|reframes?|phrasing)\b/i,
    phrases: ["AI media hype", "AI public perception"],
  },
  {
    subject: /\b(viewers?|broadcast|newsroom|journalism|headlines?)\b/i,
    detail: /\b(verify|verifies|verification|attribution|corroborat(?:e|ion))\b/i,
    rule: /\b(reporting|publish|public accountability|headlines?)\b/i,
    phrases: ["AI safety whistleblowers", "AI oversight hearing"],
  },
];

export function watchIdeas(day: number, entries: Entry[], rules: string[], avoid: string[]) {
  const current = concernsAt(entries, day)
    .filter((c) => !c.resolved && c.intensity > 0)
    .map(({ root }) => [root.title, root.settle_when].join(" "));
  const matches = angles.filter(({ subject, detail, rule }) =>
    current.some((text) => subject.test(text) && detail.test(text)) && rules.some((text) => rule.test(text)),
  );
  if (matches.length !== 1) return [];
  return matches[0].phrases.filter((label) => !avoid.some((phrase) => mentions(label, phrase)));
}
