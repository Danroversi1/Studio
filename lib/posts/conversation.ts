// Conversation posts: two characters actually talk about one World story. Pure (unit-tested).
//
//   six turns, A B A B A B, all dialogue. A brings the story up; nobody hands out a summary
//   and nobody advertises. What the post says about the facts lives OUTSIDE the dialogue, in
//   code-built metadata: a source note (who reported it, when, how well supported it is,
//   said once and accurately) and the call to follow.
//
// Checks: shape and lengths; no outlet that didn't report it (or a related story); nobody
// treats an unconfirmed story as confirmed; no promotion inside the dialogue (blocks).
// Warnings for what makes dialogue dead: automatic agreement, repeated caveats, a tidy
// summary at the end, every turn the same length, and new figures.
import { outletsNamed, type Check, type StoryBundle } from "./carousel";

export type TurnRole = "news" | "reply" | "cta";
export interface Turn { role: TurnRole; speaker: string; name: string; text: string }
/** "cta" only appears in posts written before the CTA moved out of the dialogue. */
export const TURN_ROLES: TurnRole[] = ["news", "reply", "reply", "reply", "reply", "reply"];
export const TURN_LIMIT: Record<TurnRole, number> = { news: 340, reply: 340, cta: 200 };
export const TURN_LABEL: Record<TurnRole, string> = { news: "Brings it up", reply: "", cta: "Follow for more" };
export const DEFAULT_CTA = "Follow for more conversations about the news.";

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();
const numbers = (s: string) => [...s.matchAll(/\b\d[\d,.]*\b/g)].map((m) => m[0].replace(/[,.]$/, ""));
export const HEDGE = /\b(unconfirmed|not (yet )?confirmed|hasn'?t been confirmed|unverified|one outlet|only one (outlet|source|report)|single source|reportedly|allegedly|if (it'?s|this is) true|if true)\b/gi;
export const CERTAIN = /\b(it'?s (been )?confirmed|confirmed that|officially|it'?s official|we now know|it is a fact)\b/i;
export const AGREE = /^\s*(exactly|absolutely|totally|i agree|agreed|you'?re (so )?right|great point|good point|true[,.!]|so true|100%|couldn'?t agree)/i;
export const SUMMARY = /\b(at the end of the day|in the end|ultimately|to sum up|all in all|bottom line|what this (really )?shows|the (real )?lesson)\b/i;
export const PROMO = /\b(follow (me|us|for)|subscribe|like and share|link in (my )?bio|hit the|smash that|stay tuned|turn on notifications)\b/i;

const PUBLIC_STANDING: Record<string, string> = {
  reported: "Reported by several outlets.", confirmed: "Checked against the reports.", single: "One outlet so far; not confirmed elsewhere.",
  rumor: "Unconfirmed: reported as a claim.", disputed: "Disputed.",
};
/** The one place a post states where the story comes from and how well supported it is. */
export function sourceNote(b: StoryBundle): string {
  const o = b.outlets.length ? (b.outlets.length <= 3 ? b.outlets.join(", ") : `${b.outlets.slice(0, 3).join(", ")} and ${b.outlets.length - 3} more`) : "an unnamed outlet";
  const day = new Date(b.first).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  return `Source: ${o}, first reported ${day}. ${PUBLIC_STANDING[b.standing] ?? b.standing_label}`;
}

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
  const shapeOk = turns.length === 6 && turns[0]?.role === "news" && turns.every((t, i) => t.speaker === turns[i % 2].speaker) && turns[0].speaker !== turns[1]?.speaker;
  add("shape", shapeOk, true, shapeOk ? "Six turns, the two characters taking turns." : "A conversation needs six turns, alternating between the two characters.");
  for (const [i, t] of turns.entries()) {
    const len = t.text.length;
    if (!len) add(`empty-${i}`, false, true, `Turn ${i + 1} (${t.name}) is empty.`);
    else if (len > TURN_LIMIT[t.role]) add(`long-${i}`, false, true, `Turn ${i + 1} (${t.name}) is ${len} characters; keep it under ${TURN_LIMIT[t.role]}.`);
  }
  if (!out.some((c) => c.id.startsWith("long-") || c.id.startsWith("empty-"))) add("length", true, true, "Every turn fits on a phone screen.");

  // Accuracy: the source note carries the standing; the dialogue just mustn't overstate it.
  const shaky = b.standing !== "reported" && b.standing !== "confirmed";
  const overstated = shaky ? turns.filter((t) => CERTAIN.test(t.text)).map((t) => t.name) : [];
  add("standing", overstated.length === 0, true, overstated.length ? `${overstated.join(", ")} treats it as confirmed, but it's "${b.standing_label}".` : "Nobody overstates how well supported the story is.");

  const reported = new Set([...b.outlets, ...(b.related ?? []).flatMap((r) => r.outlets)].map(norm));
  const others = [...new Set(knownOutlets.filter((o) => !reported.has(norm(o))))];
  const wrong = [...new Set(turns.flatMap((t) => outletsNamed(t.text, others)))];
  add("outlets", wrong.length === 0, true, wrong.length ? `Names ${wrong.join(", ")}, which didn't report this story or the related ones.` : "Every outlet named really reported this story (or a related one).");

  const promo = turns.filter((t) => t.role !== "cta" && PROMO.test(t.text)).map((_, i) => i + 1);
  add("promo", promo.length === 0, true, promo.length ? "Someone advertises inside the dialogue. The call to follow belongs in the post, not in their mouths." : "No promotion in the dialogue.");

  // What makes dialogue dead (warnings: she decides).
  const agreeing = turns.slice(1).filter((t) => AGREE.test(t.text)).length;
  add("agreement", agreeing === 0, false, agreeing ? `${agreeing} turn${agreeing > 1 ? "s" : ""} open by simply agreeing. Real people push back, deflect or change the subject.` : "No automatic agreement.");
  const hedges = turns.reduce((n, t) => n + (t.text.match(HEDGE)?.length ?? 0), 0);
  add("caveats", hedges <= 1, false, hedges > 1 ? `The uncertainty is repeated ${hedges} times. The source note already says it once.` : "Uncertainty isn't repeated in the dialogue.");
  const last = turns[turns.length - 1]?.text ?? "";
  add("summary", !SUMMARY.test(last), false, SUMMARY.test(last) ? "The last turn wraps it up neatly. Let it end mid-thought, on an edge." : "No tidy summary at the end.");
  const lens = turns.map((t) => t.text.length).filter(Boolean);
  const varied = lens.length < 2 || Math.max(...lens) >= 2 * Math.min(...lens);
  add("rhythm", varied, false, varied ? "Turn lengths vary." : "Every turn is about the same length. Vary it: a one-liner can land harder than a paragraph.");

  const known = new Set([...b.sources.map((s) => s.headline), ...(b.related ?? []).map((r) => r.headline)].flatMap(numbers));
  const loose = [...new Set(turns.flatMap((t) => numbers(t.text)).filter((n) => !known.has(n)))];
  add("numbers", loose.length === 0, false, loose.length ? `Uses ${loose.join(", ")}, which no report headline contains. Check it's not an invented fact.` : "No new figures.");
  return out;
}

/** The whole post as text: the dialogue, then the source note and the call to follow. */
export function conversationText(turns: Turn[], meta?: { source_note?: string; cta?: string }): string {
  const talk = turns.filter((t) => t.role !== "cta").map((t) => `${t.name}: ${t.text}`).join("\n\n");
  const tail = [meta?.source_note, meta?.cta ?? turns.find((t) => t.role === "cta")?.text].filter(Boolean);
  return tail.length ? `${talk}\n\n—\n${tail.join("\n")}` : talk;
}

/** The writer's JSON: { turns: [six strings], why: [...] }. */
export function readConversationAnswer(text: string): { turns: string[]; why: unknown; aims: { a: string; b: string } | null; temperature: string } | null {
  const a = text.indexOf("{"), z = text.lastIndexOf("}");
  if (a < 0 || z <= a) return null;
  try {
    const d = JSON.parse(text.slice(a, z + 1)) as { turns?: unknown; why?: unknown; aims?: { A?: unknown; B?: unknown }; temperature?: unknown };
    if (!Array.isArray(d.turns) || d.turns.length !== 6) return null;
    const turns = d.turns.map((t) => (typeof t === "string" ? t : t && typeof t === "object" && typeof (t as { text?: unknown }).text === "string" ? (t as { text: string }).text : "").trim());
    const aim = (x: unknown) => (typeof x === "string" ? x.trim().slice(0, 240) : "");
    const aims = d.aims && (aim(d.aims.A) || aim(d.aims.B)) ? { a: aim(d.aims.A), b: aim(d.aims.B) } : null;
    return turns.every(Boolean) ? { turns, why: d.why, aims, temperature: typeof d.temperature === "string" ? d.temperature.trim().slice(0, 240) : "" } : null;
  } catch { return null; }
}
