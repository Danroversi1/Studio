// A private staging suggestion for this rehearsal. Never forward the matched
// wording to another character or use this draft as an access permission.
export type Sharing = { shareable: "yes" | "no" | "conditional"; outside: boolean };

const reader =
  /\b(?:(?:independent|external|outside|second)[ -](?:review(?:er)?s?|audit(?:or)?s?|teams?|evaluat(?:ion|or)s?|checks?|opinions?|assessments?|experts?|investigat(?:ion|or)s?|verification|corroboration|sources?)|independently (?:confirm|check|review|corroborate|verify)\w*|corroborat(?:e[sd]?|ion|ing))\b/i;
const decline =
  /\b(?:no|without|skip|avoid|never|not|decline|refuse|don['’]t|doesn['’]t)\s+(?:(?:ask(?:ing)? for|request(?:ing)?|requir(?:e|ing)|seek(?:ing)?|need(?: for)?|order|obtain|get|use)\s+)?(?:(?:an?|the|any)\s+)?$/i;
const unneeded =
  /^\s+(?:(?:is|are|was|were)\s+)?(?:unnecessary|unneeded|forbidden|prohibited|not (?:needed|required|necessary|allowed))\b/i;

function evidence(test: string) {
  const match = reader.exec(test);
  if (!match) return { outside: false, reason: "No outside check is specified." };
  const before = decline.exec(test.slice(0, match.index));
  const after = unneeded.exec(test.slice(match.index + match[0].length));
  if (before || after)
    return {
      outside: false,
      reason: "“" + (before?.[0] ?? "") + match[0] + (after?.[0] ?? "") + "” rules out an outside check.",
    };
  return { outside: true, reason: `“${match[0]}” suggests an outside check.` };
}

// Match a condition *on disclosure*. A deadline for the work itself
// (“independent review before launch”) says nothing about whom to tell.
const tell = String.raw`(?:shar(?:e|ed|ing)|disclos(?:e|ed|ing|ure)|send(?:ing)?|forward(?:ing)?|tell(?:ing)?|reveal(?:ing)?|show(?:ing)?)`;
const keep = String.raw`(?:keep|kept|remain|stay|is|are)\s+(?:[\w’-]+\s+){0,4}(?:private|confidential|secret|internal)(?=$|[.,;!]|\s+(?:until|unless|pending|before|after|if|from|for|within|and|without)\b)`;
const ban = new RegExp(
  String.raw`\b(?:(?:not|never|cannot|avoid|no|don['’]t|mustn['’]t|can['’]t)\s+${tell}|${tell}\s+is\s+(?:prohibited|forbidden)|${keep}|internal use only|strictly confidential|withhold)\b`,
  "i",
);
const gate = new RegExp(
  String.raw`\b(?:(?:before|prior to)\s+${tell}|(?:${tell}|${keep}|withhold)\s+(?:[\w’-]+\s+){0,5}?(?:until|unless|without|after|if|pending|only with)|(?:if|after|once)\s+[^.;,]{1,48},\s*${tell})\b`,
  "i",
);

const restrictedAudience = new RegExp(
  String.raw`\b(?:only\s+${tell}|${tell}\s+(?:[\w’-]+\s+){0,5}only)\b`,
  "i",
);

export function sharingFor(test: string, kept?: Sharing): Sharing & { why: string } {
  if (kept)
    return {
      shareable: kept.shareable,
      outside: kept.outside,
      why: "The director confirmed these choices for this rehearsal.",
    };
  const { outside, reason } = evidence(test);
  const blocked = ban.exec(test);
  const condition = gate.exec(test) ?? restrictedAudience.exec(test);
  if (blocked && !condition)
    return { shareable: "no", outside, why: "“" + blocked[0] + "” keeps the reply private. " + reason };
  if (condition)
    return {
      shareable: "conditional",
      outside,
      why: "“" + condition[0] + "” sets a condition on sharing. " + reason,
    };
  return { shareable: "yes", outside, why: "No sharing restriction found. " + reason };
}
