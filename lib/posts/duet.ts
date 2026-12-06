// News carousels: two to four characters in a dramatic conversation prompted by real news,
// drafted by OpenAI and edited by Claude. Pure (unit-tested): no model, no network.
//
//   slide 1      hook: interest in the issue, without assuming the reader knows the news
//   slides 2–4   context (1–3 slides): what happened, who's involved, how it works, why it
//                matters now, what's established / disputed / unknown. Facts only from the
//                sources. A small source line (outlets, dates, verification) sits under them.
//   then         the characters (2–4) discuss what was just explained
//   last         an unresolved question
//
// Sourcing and the call to follow live in the source line and caption, never in a character's
// mouth. The caption always labels the dialogue as fiction about real reporting.
import { outletsNamed, type Check, type StoryBundle } from "./carousel";
import { AGREE, CERTAIN, HEDGE, PROMO, SUMMARY, sourceNote } from "./conversation";

/** "news" only appears in posts drafted before context slides replaced the code-built news slide. */
export type DuetRole = "hook" | "context" | "news" | "line" | "question";
export interface DuetSlide { role: DuetRole; text: string; speaker?: string; name?: string }
export const DUET_LIMIT: Record<DuetRole, number> = { hook: 120, context: 300, news: 360, line: 230, question: 150 };
export const DUET_LABEL: Record<DuetRole, string> = { hook: "Hook", context: "Context", news: "The news", line: "", question: "Question" };
export const CAPTION_LIMIT = 700;
export const MAX_CONTEXT = 3, MAX_LINES = 9, MAX_CAST = 4, MAX_SLIDES = 14;
export const LETTERS = ["A", "B", "C", "D"] as const;
export type Letter = (typeof LETTERS)[number];
export const FICTION_LABEL = "Fictional characters from the film Emergence, reacting to real reporting. The dialogue is invented; the news is not.";

export interface DuetDraft {
  /** The principal ideas the writer found in the source text, which the carousel debates. */
  ideas?: string[];
  hook: string; context: string[]; lines: { speaker: Letter; text: string }[]; question: string; caption: string;
  /** Per character: why they're in this conversation, and what they want from it right now. */
  cast: { speaker: Letter; purpose: string; goal: string }[];
  tension: string; turn: string;
}
export const CRITIQUE_KEYS = ["audience", "context", "fidelity", "conversation", "tension", "clarity", "pacing"] as const;
export interface Critique {
  verdict: "approve" | "revise";
  scores: Record<(typeof CRITIQUE_KEYS)[number], number>;
  notes: string[];
  /** The brief OpenAI follows to write the final post, designed for the selected audience. */
  revision_brief: string;
  /** How the brief means to grab this audience's attention, and what it should leave them understanding. */
  hook_strategy?: string; takeaway?: string;
}

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
const numbers = (s: string) => [...s.matchAll(/\b\d[\d,.]*\b/g)].map((m) => m[0].replace(/[,.]$/, ""));
const str = (x: unknown, max: number) => (typeof x === "string" ? x.replace(/\r/g, "").trim().slice(0, max) : "");
const json = (text: string): Record<string, unknown> | null => {
  const a = text.indexOf("{"), z = text.lastIndexOf("}");
  if (a < 0 || z <= a) return null;
  try { return JSON.parse(text.slice(a, z + 1)) as Record<string, unknown>; } catch { return null; }
};

/** The small source line under the context: outlets, first reported, verification status. */
export const sourceLine = (b: StoryBundle) => sourceNote(b);

/** Read the drafting model's JSON for a cast of `castSize` (2–4). Null if the shape is wrong. */
export function readDraft(text: string, castSize = 2): DuetDraft | null {
  const d = json(text);
  if (!d) return null;
  const allowed = LETTERS.slice(0, Math.min(MAX_CAST, Math.max(2, castSize)));
  const lines = (Array.isArray(d.lines) ? d.lines : []).map((l) => {
    const o = (l ?? {}) as { speaker?: unknown; text?: unknown };
    const sp = String(o.speaker ?? "").trim().toUpperCase() as Letter;
    return { speaker: sp, ok: (allowed as readonly string[]).includes(sp), text: str(o.text, 1000) };
  });
  const context = (Array.isArray(d.context) ? d.context : typeof d.context === "string" ? [d.context] : []).map((c) => str(c, 1000)).filter(Boolean);
  const hook = str(d.hook, 400), question = str(d.question, 400);
  if (!hook || !question || !context.length || context.length > MAX_CONTEXT) return null;
  if (lines.length < Math.max(3, allowed.length) || lines.length > MAX_LINES || lines.some((l) => !l.ok || !l.text)) return null;
  if (allowed.some((x) => !lines.some((l) => l.speaker === x))) return null;   // every selected character speaks
  const castIn = (Array.isArray(d.cast) ? d.cast : []) as { speaker?: unknown; purpose?: unknown; goal?: unknown }[];
  const goals = (d.goals ?? {}) as Record<string, unknown>;
  const cast = allowed.map((x) => {
    const c = castIn.find((y) => String(y?.speaker ?? "").trim().toUpperCase() === x);
    return { speaker: x, purpose: str(c?.purpose, 240), goal: str(c?.goal ?? goals[x], 240) };
  });
  const ideas = (Array.isArray(d.ideas) ? d.ideas : []).map((x) => str(x, 300)).filter(Boolean).slice(0, 6);
  return { ideas, hook, context, lines: lines.map(({ speaker, text: t }) => ({ speaker, text: t })), question, caption: str(d.caption, 1500),
    cast, tension: str(d.tension, 400), turn: str(d.turn, 300) };
}

export function assembleDuet(d: DuetDraft, cast: { id: string; name: string }[]): DuetSlide[] {
  const who = (l: Letter) => cast[LETTERS.indexOf(l)];
  return [
    { role: "hook", text: d.hook },
    ...d.context.map((t) => ({ role: "context" as const, text: t })),
    ...d.lines.map((l) => { const w = who(l.speaker); return { role: "line" as const, speaker: w.id, name: w.name, text: l.text }; }),
    { role: "question", text: d.question },
  ];
}

/** The publishable caption: the writer's words, then the fiction label, the source line and the call to follow. */
export function buildCaption(caption: string, b: StoryBundle, cta: string): string {
  return [caption.trim(), FICTION_LABEL, sourceLine(b), cta.trim()].filter(Boolean).join("\n\n");
}

/** Alt text per slide, from the slide itself (the slides are text). */
export function altText(slides: DuetSlide[], source?: string): string[] {
  const lastContext = slides.map((s) => s.role).lastIndexOf("context");
  return slides.map((s, i) => {
    const head = `Slide ${i + 1} of ${slides.length}.`;
    const body = s.text.replace(/\s+/g, " ").trim();
    if (s.role === "line") return `${head} ${s.name} says: ${body}`;
    if (s.role === "context") return `${head} Context: ${body}${i === lastContext && source ? ` ${source}` : ""}`;
    if (s.role === "news") return `${head} The news: ${body}`;
    return `${head} ${body}`;
  });
}

export function checkDuet(slides: DuetSlide[], caption: string, b: StoryBundle, knownOutlets: string[], castIds?: string[]): Check[] {
  const out: Check[] = [];
  const add = (id: string, ok: boolean, block: boolean, message: string) => out.push({ id, ok, block, message });
  const roles = slides.map((s) => s.role);
  const lines = slides.filter((s) => s.role === "line");
  const ctx = slides.filter((s) => s.role === "context" || s.role === "news");
  const firstLine = roles.indexOf("line");
  const speakers = [...new Set(lines.map((s) => s.speaker))];
  const shapeOk = slides.length <= MAX_SLIDES && roles[0] === "hook" && roles[roles.length - 1] === "question"
    && ctx.length >= 1 && ctx.length <= MAX_CONTEXT && firstLine > 0 && roles.slice(1, firstLine).every((r) => r === "context" || r === "news")
    && roles.slice(firstLine, -1).every((r) => r === "line") && speakers.length >= 2 && speakers.length <= MAX_CAST;
  add("shape", shapeOk, true, shapeOk ? `${slides.length} slides: hook, ${ctx.length} context, ${lines.length} lines from ${speakers.length} characters, a question.`
    : "Needs a hook, 1–3 context slides before anyone speaks, lines from 2–4 characters, and a closing question (14 slides at most).");
  const missing = (castIds ?? []).filter((id) => !speakers.includes(id));
  add("cast", missing.length === 0, true, missing.length ? "Every selected character must speak at least once." : "Every selected character speaks.");
  const bad = slides.map((s, i) => ({ s, i, len: s.text.trim().length })).filter((x) => !x.len || x.len > DUET_LIMIT[x.s.role]);
  add("length", bad.length === 0, true, bad.length ? bad.map((x) => (x.len ? `Slide ${x.i + 1} is ${x.len} characters (limit ${DUET_LIMIT[x.s.role]}).` : `Slide ${x.i + 1} is empty.`)).join(" ") : "Every slide reads comfortably on a phone.");
  const capOk = caption.includes(FICTION_LABEL) && caption.includes("Source: ");
  add("caption", capOk, true, capOk ? "The caption labels the dialogue as fiction and carries the source." : "The caption must keep the fiction label and the source line.");

  const shaky = b.standing !== "reported" && b.standing !== "confirmed";
  const over = shaky && slides.some((s) => s.role !== "news" && CERTAIN.test(s.text));
  add("standing", !over, true, over ? `A slide treats it as confirmed, but it's "${b.standing_label}".` : "Nothing overstates how well supported the story is.");

  const reported = new Set([...b.outlets, ...(b.related ?? []).flatMap((r) => r.outlets)].map(norm));
  const others = [...new Set(knownOutlets.filter((o) => !reported.has(norm(o))))];
  const wrong = [...new Set([...slides.map((s) => s.text), caption].flatMap((t) => outletsNamed(t, others)))];
  add("outlets", wrong.length === 0, true, wrong.length ? `Names ${wrong.join(", ")}, which didn't report this story.` : "Every outlet named really reported this story.");
  const promo = lines.some((s) => PROMO.test(s.text));
  add("promo", !promo, true, promo ? "A character advertises. Calls to follow belong in the caption." : "No call to action in the dialogue.");

  const agreeing = lines.slice(1).filter((s) => AGREE.test(s.text)).length;
  add("agreement", agreeing === 0, false, agreeing ? `${agreeing} line${agreeing > 1 ? "s" : ""} open by simply agreeing.` : "No automatic agreement.");
  const hedges = lines.reduce((n, s) => n + (s.text.match(HEDGE)?.length ?? 0), 0);
  add("caveats", hedges <= 1, false, hedges > 1 ? `The uncertainty is repeated ${hedges} times in the dialogue. The context already says it.` : "Uncertainty isn't repeated in the dialogue.");
  const end = `${lines[lines.length - 1]?.text ?? ""} ${slides[slides.length - 1]?.text ?? ""}`;
  add("summary", !SUMMARY.test(end), false, SUMMARY.test(end) ? "It ends on a tidy conclusion. Leave it open." : "No tidy moral at the end.");
  const lens = lines.map((s) => s.text.length).filter(Boolean);
  const varied = lens.length < 2 || Math.max(...lens) >= 1.8 * Math.min(...lens);
  add("rhythm", varied, false, varied ? "Line lengths vary." : "Every line is about the same length.");
  const known = new Set([b.headline, b.source_notes ?? "", ...b.sources.map((s) => s.headline), ...(b.related ?? []).map((r) => r.headline)].flatMap(numbers));
  const loose = [...new Set(slides.filter((s) => s.role !== "news").flatMap((s) => numbers(s.text)).filter((n) => !known.has(n)))];
  add("numbers", loose.length === 0, false, loose.length ? `Uses ${loose.join(", ")}, which the source material doesn't contain. Check it's not an invented fact.` : "No new figures.");
  return out;
}

export function readCritique(text: string): Critique | null {
  const d = json(text);
  if (!d) return null;
  const s = (d.scores ?? {}) as Record<string, unknown>;
  const score = (k: string) => Math.min(5, Math.max(1, Math.round(Number(s[k]) || 3)));
  const notes = (Array.isArray(d.notes) ? d.notes : []).map((n) => str(n, 400)).filter(Boolean).slice(0, 8);
  const brief = str(d.brief ?? d.revision_brief, 2500);
  const verdict = brief ? "revise" : "approve";
  return { verdict, scores: Object.fromEntries(CRITIQUE_KEYS.map((k) => [k, score(k)])) as Critique["scores"], notes, revision_brief: brief,
    hook_strategy: str(d.hook_strategy, 400), takeaway: str(d.takeaway, 400) };
}

/** Everything publishable, as text: slides, then caption, then alt text. */
export function duetText(slides: DuetSlide[], caption: string, source?: string): string {
  const lastContext = slides.map((s) => s.role).lastIndexOf("context");
  const body = slides.map((s, i) => `Slide ${i + 1} · ${s.role === "line" ? s.name : DUET_LABEL[s.role]}\n${s.text.trim()}${i === lastContext && source ? `\n[source line] ${source}` : ""}`).join("\n\n");
  return `${body}\n\n— Caption —\n${caption}\n\n— Alt text —\n${altText(slides, source).join("\n")}`;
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
