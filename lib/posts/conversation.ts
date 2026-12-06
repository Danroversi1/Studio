// Conversation posts: two characters talk about one World story. Pure (unit-tested).
//
//   turn 1  A sets the news: what happened, who reported it, how well supported it is
//   turns 2–5  B, A, B, A react to each other (their views, in their voices)
//   turn 6  B closes with a call to follow for more
//
// Speakers are fixed by code (the writer only fills the six texts). Checks: six turns in
// order, lengths, the opener names an outlet that reported it, an unconfirmed / one-outlet /
// disputed story is flagged as such in the opener, no outlet named that didn't report it or a
// related story, and a warning for figures no report contains.
import { outletsNamed, type Check, type StoryBundle } from "./carousel";

export type TurnRole = "news" | "reply" | "cta";
export interface Turn { role: TurnRole; speaker: string; name: string; text: string }
export const TURN_ROLES: TurnRole[] = ["news", "reply", "reply", "reply", "reply", "cta"];
export const TURN_LIMIT: Record<TurnRole, number> = { news: 320, reply: 280, cta: 200 };
export const TURN_LABEL: Record<TurnRole, string> = { news: "Sets the news", reply: "Reply", cta: "Follow for more" };

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();
const numbers = (s: string) => [...s.matchAll(/\b\d[\d,.]*\b/g)].map((m) => m[0].replace(/[,.]$/, ""));
const HEDGED = /\b(unconfirmed|not (yet )?confirmed|hasn'?t been confirmed|unverified|one outlet|only one|single source|just one (outlet|report|source)|reportedly|allegedly|disputed|rumou?r(ed|s)?|claims?)\b/i;

/** The six turns, speakers alternating A, B, A, B, A, B. */
export function assembleTurns(texts: string[], a: { id: string; name: string }, b: { id: string; name: string }): Turn[] {
  return TURN_ROLES.map((role, i) => {
    const who = i % 2 === 0 ? a : b;
    return { role, speaker: who.id, name: who.name, text: String(texts[i] ?? "").trim() };
  });
}

export function checkConversation(turns: Turn[], b: StoryBundle, knownOutlets: string[]): Check[] {
  const out: Check[] = [];
  const add = (id: string, ok: boolean, block: boolean, message: string) => out.push({ id, ok, block, message });
  const shapeOk = turns.length === 6 && turns.every((t, i) => t.role === TURN_ROLES[i]) && turns.every((t, i) => t.speaker === turns[i % 2].speaker) && turns[0].speaker !== turns[1].speaker;
  add("shape", shapeOk, true, shapeOk ? "Six turns, the two characters taking turns." : "A conversation needs six turns, alternating between the two characters.");
  for (const [i, t] of turns.entries()) {
    const len = t.text.length;
    if (!len) add(`empty-${i}`, false, true, `Turn ${i + 1} (${t.name}) is empty.`);
    else if (len > TURN_LIMIT[t.role]) add(`long-${i}`, false, true, `Turn ${i + 1} (${t.name}) is ${len} characters; keep it under ${TURN_LIMIT[t.role]}.`);
  }
  if (!out.some((c) => c.id.startsWith("long-") || c.id.startsWith("empty-"))) add("length", true, true, "Every turn fits on a phone screen.");

  const opener = turns[0]?.text ?? "";
  const named = outletsNamed(opener, b.outlets);
  add("attribution", named.length > 0, true, named.length ? `The opener says who reported it (${named.join(", ")}).` : `The opening turn must say who reported it (${b.outlets.slice(0, 3).join(", ") || "the outlet"}).`);
  const needsStanding = b.standing !== "reported" && b.standing !== "confirmed";
  const hedged = !needsStanding || HEDGED.test(opener);
  add("standing", hedged, true, hedged ? `The opener is honest about how well supported it is (${b.standing_label}).` : `The opening turn must make clear it's "${b.standing_label}".`);

  const reported = new Set([...b.outlets, ...(b.related ?? []).flatMap((r) => r.outlets)].map(norm));
  const others = [...new Set(knownOutlets.filter((o) => !reported.has(norm(o))))];
  const wrong = [...new Set(turns.flatMap((t) => outletsNamed(t.text, others)))];
  add("outlets", wrong.length === 0, true, wrong.length ? `Names ${wrong.join(", ")}, which didn't report this story or the related ones.` : "Every outlet named really reported this story (or a related one).");

  const known = new Set([...b.sources.map((s) => s.headline), ...(b.related ?? []).map((r) => r.headline)].flatMap(numbers));
  const loose = [...new Set(turns.flatMap((t) => numbers(t.text)).filter((n) => !known.has(n)))];
  add("numbers", loose.length === 0, false, loose.length ? `Uses ${loose.join(", ")}, which no report headline contains. Check it's not an invented fact.` : "No new figures.");
  return out;
}

export const conversationText = (turns: Turn[]) => turns.map((t) => `${t.name}: ${t.text}`).join("\n\n");

/** The writer's JSON: { turns: [six strings], why: [...] }. */
export function readConversationAnswer(text: string): { turns: string[]; why: unknown } | null {
  const a = text.indexOf("{"), z = text.lastIndexOf("}");
  if (a < 0 || z <= a) return null;
  try {
    const d = JSON.parse(text.slice(a, z + 1)) as { turns?: unknown; why?: unknown };
    if (!Array.isArray(d.turns) || d.turns.length !== 6) return null;
    const turns = d.turns.map((t) => (typeof t === "string" ? t : t && typeof t === "object" && typeof (t as { text?: unknown }).text === "string" ? (t as { text: string }).text : "").trim());
    return turns.every(Boolean) ? { turns, why: d.why } : null;
  } catch { return null; }
}
