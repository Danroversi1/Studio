import type { BeatLink } from "./director-beats";
import { reportMatcher } from "./relevance";
import { DAYS, type Actor } from "./types";

export type Suggestion = Pick<BeatLink, "concern" | "reading"> & { reason: string };

// Compare only the selected participant's own open concerns. A suggestion
// never creates a source, decides what happened or assigns a participant.
export function suggestReading(event: string, actor: Pick<Actor, "concerns">, offset: number): Suggestion | undefined {
  if (!Number.isInteger(offset) || offset < 0 || offset >= DAYS) return;
  const text = event.normalize("NFKC").trim().toLowerCase();
  // Skip negated outcomes, questions and hypotheticals. Leave their meaning to the director.
  if (!text || /\?|\b(no|not|never|without|if|might|rumou?rs?|almost|avoids?|averted|denies|denied|prevents?|prevented)\b|n['’]t\b/.test(text)) return;
  const harm = /\b(injur\w*|fatal\w*|kill\w*|death\w*|casualt\w*|explodes?|explosion|collisions?)\b/.test(text) ||
    (/\b(crash|crashes|crashed)\b/.test(text) && /\b(flight|plane|aircraft|train|car|bus|truck|ship|pilot)\b/.test(text));
  const assurance = /\b(clear|safe|all-clear|cleared|approved|reassur\w*|assured)\b/.test(text);
  const loss = /\b(fails?|failed|failure|loss|loses?|lost|misses|missed|cancel\w*|delay\w*|threat\w*|halt\w*|breach\w*)\b/.test(text);
  const gain = /\b(wins?|won|passes|passed|succeeds?|succeeded|success\w*|breakthrough|funded|restored|recovered|opportunity)\b/.test(text);
  const doubt = /\b(contradict\w*|disprov\w*|retract\w*|mislead\w*|false|falsified|conflict\w*|disputed|wrong|inconsisten\w*)\b/.test(text);
  if (gain && (harm || loss || doubt)) return;

  // A product code is a stronger connection than an industry word such
  // as "release". Match the whole code so R-1 never implies R-17.
  const codes = (value: string) => value.match(/\b[a-z]+[-‑–]\d+[a-z]?\b/g)?.map(c => c.replace(/[-‑–]/, "-")) ?? [];
  const implicated = new Set(codes(text));
  const options: (Suggestion & { rank: number })[] = [];
  for (const c of actor.concerns) {
    if (c.intensity - c.fade * offset <= 0) continue;
    const wording = [c.title, c.stake, c.commitment, c.test].filter(Boolean).join(" ").toLowerCase();
    const related = codes(wording);
    const sameProduct = related.some(code => implicated.has(code));
    if (implicated.size && related.length && !sameProduct) continue;
    const offer = (rank: number, reading: Suggestion["reading"], reason: string) =>
      options.push({ concern: c.id, reading, reason, rank });
    // Personal responsibility needs both an explicit link to the person's own
    // conduct and a related consequence. A crash by itself cannot assign fault.
    if (harm && /\b(harm\w*|danger\w*|injur\w*|casualt\w*|lives|safety)\b/.test(wording) &&
        /\b(my|(?:his|her|their) own) (?:\w+ ){0,2}(decision|work|approval|release|advice|assurance|choice|order|signature|reassurance)\b/.test(wording)) {
      offer(sameProduct ? 4 : 3, "responsibility", "The event suggests harm and this concern involves a personal decision.");
      continue;
    }
    if (harm && sameProduct && /\b(market share|market lead|first to market|competitive edge|sales|investors?)\b/.test(wording)) {
      offer(3, "threat", "The incident involves the same product as this commercial stake.");
      continue;
    }
    if (harm && assurance && /\b(oversight|stop the system|retain control|shut (?:it|the system) down)\b/.test(wording)) {
      offer(2, "threat", "An apparent safety assurance alongside harm could put oversight at risk.");
      continue;
    }
    if (loss && /\b(missed|delay\w*|postpon\w*|late)\b/.test(text) &&
        /\b(deadline|on time|delivery date|schedule)\b/.test(wording) &&
        /\b(deadline|delivery|shipment|schedule)\b/.test(text)) {
      offer(2, "threat", "The delay could put a time commitment at risk.");
      continue;
    }
    if (!harm && !loss && !gain && !doubt) continue;
    // Use Studio's existing conservative three-term matcher for other subjects.
    // A failed test can be a setback, but conflicting evidence prompts doubt.
    const match = reportMatcher(c, c.stake, [])(text) ||
      (c.commitment && reportMatcher({ title: c.commitment, test: c.test }, undefined, [])(text));
    if (match) offer(1, doubt ? "doubt" : gain ? "opportunity" : "threat", match);
  }
  options.sort((a, b) => b.rank - a.rank);
  const first = options[0];
  if (!first || first.rank === options[1]?.rank) return;
  return { concern: first.concern, reading: first.reading, reason: first.reason };
}
