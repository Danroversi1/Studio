// News carousels: two characters in a dramatic conversation prompted by real news, drafted by
// OpenAI and edited by Claude. Pure (unit-tested): no model, no network.
//
//   slide 1  hook (creates tension without exaggerating the news)
//   slide 2  news setup, BUILT BY CODE: headline, source, date, verification status
//   slides 3…  the characters' lines (3–5 of them): interpretation, response, a turn
//   last     an unresolved question
//
// Sourcing and the call to follow live in the caption, never in a character's mouth. The
// caption always labels the dialogue as fiction about real reporting.
import { outletsNamed, type Check, type StoryBundle } from "./carousel";
import { AGREE, CERTAIN, HEDGE, PROMO, SUMMARY, sourceNote } from "./conversation";

export type DuetRole = "hook" | "news" | "line" | "question";
export interface DuetSlide { role: DuetRole; text: string; speaker?: string; name?: string }
export const DUET_LIMIT: Record<DuetRole, number> = { hook: 110, news: 360, line: 230, question: 150 };
export const DUET_LABEL: Record<DuetRole, string> = { hook: "Hook", news: "The news", line: "", question: "Question" };
export const CAPTION_LIMIT = 700;
export const FICTION_LABEL = "Fictional characters from the film Emergence, reacting to real reporting. The dialogue is invented; the news is not.";

export interface DuetDraft {
  hook: string; lines: { speaker: "A" | "B"; text: string }[]; question: string; caption: string;
  goals: { a: string; b: string }; turn: string;
}
export interface Critique {
  verdict: "approve" | "revise";
  scores: Record<"fidelity" | "conversation" | "tension" | "clarity" | "pacing", number>;
  notes: string[]; revision_brief: string;
}

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();
const numbers = (s: string) => [...s.matchAll(/\b\d[\d,.]*\b/g)].map((m) => m[0].replace(/[,.]$/, ""));
const str = (x: unknown, max: number) => (typeof x === "string" ? x.replace(/\r/g, "").trim().slice(0, max) : "");
const json = (text: string): Record<string, unknown> | null => {
  const a = text.indexOf("{"), z = text.lastIndexOf("}");
  if (a < 0 || z <= a) return null;
  try { return JSON.parse(text.slice(a, z + 1)) as Record<string, unknown>; } catch { return null; }
};

/** Slide 2, from the story only: what was reported, by whom, when, and how well supported it is. */
export function newsSlide(b: StoryBundle): string {
  return `${b.headline.replace(/\s+/g, " ")}\n\n${sourceNote(b)}`;
}

export function readDraft(text: string): DuetDraft | null {
  const d = json(text);
  if (!d) return null;
  const lines = (Array.isArray(d.lines) ? d.lines : []).map((l) => {
    const o = (l ?? {}) as { speaker?: unknown; text?: unknown };
    const sp = String(o.speaker ?? "").trim().toUpperCase();
    return { speaker: (sp === "B" ? "B" : "A") as "A" | "B", ok: sp === "A" || sp === "B", text: str(o.text, 1000) };
  });
  const hook = str(d.hook, 400), question = str(d.question, 400);
  if (!hook || !question || lines.length < 3 || lines.length > 5 || lines.some((l) => !l.ok || !l.text)) return null;
  const g = (d.goals ?? {}) as { A?: unknown; B?: unknown };
  return { hook, lines: lines.map(({ speaker, text: t }) => ({ speaker, text: t })), question, caption: str(d.caption, 1500),
    goals: { a: str(g.A, 240), b: str(g.B, 240) }, turn: str(d.turn, 300) };
}

export function assembleDuet(d: DuetDraft, b: StoryBundle, a: { id: string; name: string }, bb: { id: string; name: string }): DuetSlide[] {
  return [
    { role: "hook", text: d.hook },
    { role: "news", text: newsSlide(b) },
    ...d.lines.map((l) => { const w = l.speaker === "A" ? a : bb; return { role: "line" as const, speaker: w.id, name: w.name, text: l.text }; }),
    { role: "question", text: d.question },
  ];
}

/** The publishable caption: the writer's words, then the fiction label, the source note and the call to follow. */
export function buildCaption(caption: string, b: StoryBundle, cta: string): string {
  return [caption.trim(), FICTION_LABEL, sourceNote(b), cta.trim()].filter(Boolean).join("\n\n");
}

/** Alt text per slide, from the slide itself (the slides are text). */
export function altText(slides: DuetSlide[]): string[] {
  return slides.map((s, i) => {
    const head = `Slide ${i + 1} of ${slides.length}.`;
    const body = s.text.replace(/\s+/g, " ").trim();
    return s.role === "line" ? `${head} ${s.name} says: ${body}` : s.role === "news" ? `${head} The news: ${body}` : `${head} ${body}`;
  });
}

export function checkDuet(slides: DuetSlide[], caption: string, b: StoryBundle, knownOutlets: string[]): Check[] {
  const out: Check[] = [];
  const add = (id: string, ok: boolean, block: boolean, message: string) => out.push({ id, ok, block, message });
  const lines = slides.filter((s) => s.role === "line");
  const speakers = new Set(lines.map((s) => s.speaker));
  const shapeOk = slides.length >= 5 && slides.length <= 8 && slides[0]?.role === "hook" && slides[1]?.role === "news"
    && slides[slides.length - 1]?.role === "question" && slides.slice(2, -1).every((s) => s.role === "line") && speakers.size === 2;
  add("shape", shapeOk, true, shapeOk ? `${slides.length} slides: hook, the news, both characters, a question.` : "Needs 5–8 slides: a hook, the news, lines from both characters, and a closing question.");
  const bad = slides.map((s, i) => ({ s, i, len: s.text.trim().length })).filter((x) => !x.len || x.len > DUET_LIMIT[x.s.role]);
  add("length", bad.length === 0, true, bad.length ? bad.map((x) => (x.len ? `Slide ${x.i + 1} is ${x.len} characters (limit ${DUET_LIMIT[x.s.role]}).` : `Slide ${x.i + 1} is empty.`)).join(" ") : "Every slide reads comfortably on a phone.");
  add("caption", caption.length <= CAPTION_LIMIT + 600 && caption.includes(FICTION_LABEL), true,
    caption.includes(FICTION_LABEL) ? "The caption labels the dialogue as fiction and carries the source." : "The caption must keep the line that labels the dialogue as fiction.");

  const newsOk = norm(slides[1]?.text ?? "").includes(norm(sourceNote(b)).slice(0, 40));
  add("source", newsOk, true, newsOk ? "The news slide carries the source, date and verification status." : "The news slide must keep its source, date and verification status.");

  const written = slides.filter((s) => s.role !== "news");
  const shaky = b.standing !== "reported" && b.standing !== "confirmed";
  const over = shaky && written.some((s) => CERTAIN.test(s.text));
  add("standing", !over, true, over ? `A slide treats it as confirmed, but it's "${b.standing_label}".` : "Nothing overstates how well supported the story is.");

  const reported = new Set([...b.outlets, ...(b.related ?? []).flatMap((r) => r.outlets)].map(norm));
  const others = [...new Set(knownOutlets.filter((o) => !reported.has(norm(o))))];
  const wrong = [...new Set([...written.map((s) => s.text), caption].flatMap((t) => outletsNamed(t, others)))];
  add("outlets", wrong.length === 0, true, wrong.length ? `Names ${wrong.join(", ")}, which didn't report this story.` : "Every outlet named really reported this story.");
  const promo = lines.some((s) => PROMO.test(s.text));
  add("promo", !promo, true, promo ? "A character advertises. Calls to follow belong in the caption." : "No call to action in the dialogue.");

  const agreeing = lines.slice(1).filter((s) => AGREE.test(s.text)).length;
  add("agreement", agreeing === 0, false, agreeing ? `${agreeing} line${agreeing > 1 ? "s" : ""} open by simply agreeing.` : "No automatic agreement.");
  const hedges = lines.reduce((n, s) => n + (s.text.match(HEDGE)?.length ?? 0), 0);
  add("caveats", hedges <= 1, false, hedges > 1 ? `The uncertainty is repeated ${hedges} times in the dialogue. The news slide already says it.` : "Uncertainty isn't repeated in the dialogue.");
  const end = `${lines[lines.length - 1]?.text ?? ""} ${slides[slides.length - 1]?.text ?? ""}`;
  add("summary", !SUMMARY.test(end), false, SUMMARY.test(end) ? "It ends on a tidy conclusion. Leave it open." : "No tidy moral at the end.");
  const lens = lines.map((s) => s.text.length).filter(Boolean);
  const varied = lens.length < 2 || Math.max(...lens) >= 1.8 * Math.min(...lens);
  add("rhythm", varied, false, varied ? "Line lengths vary." : "Every line is about the same length.");
  const known = new Set([b.headline, b.source_notes ?? "", ...b.sources.map((s) => s.headline), ...(b.related ?? []).map((r) => r.headline)].flatMap(numbers));
  const loose = [...new Set(written.flatMap((s) => numbers(s.text)).filter((n) => !known.has(n)))];
  add("numbers", loose.length === 0, false, loose.length ? `Uses ${loose.join(", ")}, which the source material doesn't contain. Check it's not an invented fact.` : "No new figures.");
  return out;
}

export function readCritique(text: string): Critique | null {
  const d = json(text);
  if (!d) return null;
  const s = (d.scores ?? {}) as Record<string, unknown>;
  const score = (k: string) => Math.min(5, Math.max(1, Math.round(Number(s[k]) || 3)));
  const notes = (Array.isArray(d.notes) ? d.notes : []).map((n) => str(n, 400)).filter(Boolean).slice(0, 8);
  const brief = str(d.revision_brief, 1500);
  const verdict = d.verdict === "revise" && brief ? "revise" : "approve";
  return { verdict, scores: { fidelity: score("fidelity"), conversation: score("conversation"), tension: score("tension"), clarity: score("clarity"), pacing: score("pacing") }, notes, revision_brief: brief };
}

/** Everything publishable, as text: slides, then caption, then alt text. */
export function duetText(slides: DuetSlide[], caption: string): string {
  const body = slides.map((s, i) => `Slide ${i + 1}${s.role === "line" ? ` (${s.name})` : ""}\n${s.text.trim()}`).join("\n\n");
  return `${body}\n\n— Caption —\n${caption}\n\n— Alt text —\n${altText(slides).join("\n")}`;
}

/** A story she typed in herself: headline, where it was reported, when, and her notes. */
export function manualBundle(input: { headline: string; sources: { outlet: string; url?: string; date?: string }[]; status?: string; notes?: string }, now = new Date()): StoryBundle | null {
  const headline = input.headline.replace(/\s+/g, " ").trim().slice(0, 300);
  const sources = input.sources.map((s) => ({ outlet: s.outlet.trim().slice(0, 80), url: /^https?:\/\//i.test(s.url?.trim() ?? "") ? s.url!.trim().slice(0, 500) : null,
    at: s.date && !Number.isNaN(Date.parse(s.date)) ? new Date(s.date).toISOString() : now.toISOString() })).filter((s) => s.outlet).slice(0, 6);
  if (headline.length < 8 || !sources.length) return null;
  const outlets = [...new Set(sources.map((s) => s.outlet))];
  const standing = (["single", "reported", "rumor", "disputed"] as const).find((x) => x === input.status) ?? (outlets.length > 1 ? "reported" : "single");
  const LABEL = { single: "One outlet so far", reported: "Reported by several outlets", rumor: "Unconfirmed: a rumor or allegation", disputed: "Disputed" } as const;
  const times = sources.map((s) => s.at).sort();
  let h = 0; for (const c of `${headline}|${outlets.join("|")}`) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return { key: `manual:${h.toString(36)}`, headline, standing, standing_label: LABEL[standing], first: times[0], latest: times[times.length - 1],
    sources: sources.map((s) => ({ outlets: [s.outlet], headline, at: s.at, url: s.url })), outlets, source_notes: (input.notes ?? "").trim().slice(0, 1500) || undefined };
}
