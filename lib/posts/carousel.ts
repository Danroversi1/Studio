// Character posts (Instagram carousels), text only. Pure and deterministic (unit-tested): no
// model, no network.
//
//   slide 1  the headline + how well supported it is            — facts
//   slide 2  who reported it, and when                          — facts, built by this code
//   slide 3  what the reports said (their own headlines)        — facts, built by this code
//   slide 4  what it could mean (consequences), in the character's voice — the only opinion
//   slide 5  an invitation to follow for more news, in their voice
//
// The model writes only a shorter headline (optional), slide 4 and slide 5. Slides 2–3 come
// straight from the reports, so they can't name an outlet that didn't report the story. The
// checks below run on every draft and every edit; a failing "block" check stops approval.
import { STANDING_LABEL, storyWords, type Standing, type Story } from "../knowledge/stories";

export const SLIDE_ROLES = ["headline", "sources", "reports", "consequences", "follow"] as const;
export type SlideRole = (typeof SLIDE_ROLES)[number];
export const SLIDE_LABEL: Record<SlideRole, string> = {
  headline: "1 · Headline", sources: "2 · Who reported it", reports: "3 · What they said", consequences: "4 · What it could mean", follow: "5 · Follow for more",
};
/** Characters per slide: enough to read on a phone without scrolling. */
export const SLIDE_LIMIT: Record<SlideRole, number> = { headline: 160, sources: 420, reports: 480, consequences: 420, follow: 180 };

export interface Slide { role: SlideRole; text: string }
export interface Check { id: string; ok: boolean; block: boolean; message: string }

/** One source line: an outlet, or one wire story carried by several outlets. */
export interface SourceLine { outlets: string[]; headline: string; at: string; url: string | null }
/** What the writer and the checks work from (stored with the post as it was). */
export interface StoryBundle {
  key: string; headline: string; standing: Standing; standing_label: string; first: string; latest: string;
  sources: SourceLine[];
  /** Every outlet that reported it (distinct). */
  outlets: string[];
  /** Other World stories the writer was shown (their outlets and figures may be mentioned). */
  related?: { headline: string; standing: string; outlets: string[]; date: string }[];
  /** Her own notes on the source (for stories she typed in, or added to a World story). */
  source_notes?: string;
}

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();
const fmt = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/**
 * The story as the post uses it. The same headline carried by several outlets (a wire story)
 * is ONE source line listing them all, not one source per outlet.
 */
export function bundleOf(story: Story): StoryBundle {
  const lines = new Map<string, SourceLine>();
  for (const r of story.reports) {
    const k = storyWords(r.headline).sort().join(" ") || norm(r.headline);
    const line = lines.get(k);
    if (line) {
      if (r.outlet && !line.outlets.some((o) => norm(o) === norm(r.outlet!))) line.outlets.push(r.outlet);
    } else {
      lines.set(k, { outlets: r.outlet ? [r.outlet] : [], headline: r.headline, at: r.at, url: r.url });
    }
  }
  return {
    key: story.key, headline: story.headline, standing: story.standing, standing_label: STANDING_LABEL[story.standing],
    first: story.first, latest: story.latest, sources: [...lines.values()], outlets: story.outlets,
  };
}

/** How many independent reports there are (wire copies count once). */
export const independentSources = (b: StoryBundle) => b.sources.length;

const outletList = (o: string[]) => (o.length <= 3 ? o.join(", ") : `${o.slice(0, 3).join(", ")} and ${o.length - 3} more`);

/** Slide 1: the headline, plus the standing whenever it isn't "reported by several outlets". */
export function headlineSlide(b: StoryBundle, headline?: string | null): string {
  const h = (headline?.trim() || b.headline).replace(/\s+/g, " ");
  return b.standing === "reported" || b.standing === "confirmed" ? h : `${h}\n(${b.standing_label})`;
}

/** Slide 2: who reported it and when. Built from the reports only. */
export function sourcesSlide(b: StoryBundle): string {
  const n = independentSources(b);
  const head = n === 1 ? "Reported by" : `Reported by ${n} independent sources`;
  const rows = b.sources.slice(0, 4).map((s) => {
    const who = s.outlets.length ? (s.outlets.length > 1 ? `${outletList(s.outlets)} (the same report)` : s.outlets[0]) : "An unnamed outlet";
    return `• ${who}, ${fmt(s.at)}`;
  });
  const more = b.sources.length > 4 ? [`• and ${b.sources.length - 4} more`] : [];
  return [head, ...rows, ...more, `First reported ${fmt(b.first)}.`].join("\n");
}

/** Slide 3: what the reports themselves said (their own headlines, attributed). */
export function reportsSlide(b: StoryBundle): string {
  const rows = b.sources.slice(0, 3).map((s) => `“${s.headline}” (${s.outlets[0] ?? "unnamed outlet"})`);
  return ["What they said", ...rows].join("\n");
}

/** The five slides: 1–3 from the story, 4–5 from the writer. */
export function assemble(b: StoryBundle, w: { headline?: string | null; consequences: string; follow: string }): Slide[] {
  return [
    { role: "headline", text: headlineSlide(b, headlineFits(b, w.headline) ? w.headline : null) },
    { role: "sources", text: sourcesSlide(b) },
    { role: "reports", text: reportsSlide(b) },
    { role: "consequences", text: w.consequences.trim() },
    { role: "follow", text: w.follow.trim() },
  ];
}

/** A rewritten headline may only use words that the reports' own headlines use (plus at most one). */
export function headlineFits(b: StoryBundle, headline: string | null | undefined): boolean {
  if (!headline?.trim()) return false;
  const known = new Set(b.sources.flatMap((s) => storyWords(s.headline)));
  const extra = storyWords(headline).filter((w) => !known.has(w));
  return extra.length <= 1;
}

/** Outlet names that appear in a text (case-insensitive, whole words). */
export function outletsNamed(text: string, outlets: string[]): string[] {
  const t = ` ${norm(text)} `;
  return outlets.filter((o) => {
    const n = norm(o);
    if (n.length < 3) return false;
    const re = new RegExp(`(^|[^\\p{L}\\p{N}])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^\\p{L}\\p{N}]|$)`, "u");
    return re.test(t);
  });
}

const numbers = (s: string) => [...s.matchAll(/\b\d[\d,.]*\b/g)].map((m) => m[0].replace(/[,.]$/, ""));

/**
 * Checks on a carousel. `knownOutlets` is every outlet in the film's World (so a slide that
 * names one that didn't report this story is caught). Blocks: wrong number of slides, a slide
 * over its length, an outlet that didn't report it, a missing standing on slide 1, an empty
 * slide. Warnings: a number on slides 4–5 that no report headline contains.
 */
export function checkCarousel(slides: Slide[], b: StoryBundle, knownOutlets: string[]): Check[] {
  const out: Check[] = [];
  const add = (id: string, ok: boolean, block: boolean, message: string) => out.push({ id, ok, block, message });
  const roles = slides.map((s) => s.role).join(",");
  add("shape", roles === SLIDE_ROLES.join(","), true, roles === SLIDE_ROLES.join(",") ? "Five slides in order." : "A carousel needs the five slides in order.");
  for (const s of slides) {
    const len = s.text.trim().length;
    if (!len) add(`empty-${s.role}`, false, true, `${SLIDE_LABEL[s.role]} is empty.`);
    else if (len > SLIDE_LIMIT[s.role]) add(`long-${s.role}`, false, true, `${SLIDE_LABEL[s.role]} is ${len} characters; keep it under ${SLIDE_LIMIT[s.role]}.`);
  }
  if (!out.some((c) => c.id.startsWith("long-") || c.id.startsWith("empty-"))) add("length", true, true, "Every slide fits on a phone screen.");

  const reported = new Set([...b.outlets, ...(b.related ?? []).flatMap((r) => r.outlets)].map(norm));
  const others = [...new Set(knownOutlets.filter((o) => !reported.has(norm(o))))];
  const wrong = [...new Set(slides.flatMap((s) => outletsNamed(s.text, others)))];
  add("outlets", wrong.length === 0, true, wrong.length ? `Names ${wrong.join(", ")}, which didn't report this story or the related ones.` : "Every outlet named really reported this story (or a related one the writer was shown).");

  const first = slides.find((s) => s.role === "headline")?.text ?? "";
  const needsStanding = b.standing !== "reported" && b.standing !== "confirmed";
  const hasStanding = !needsStanding || norm(first).includes(norm(b.standing_label));
  add("standing", hasStanding, true, hasStanding ? `Slide 1 says how well supported it is (${b.standing_label}).` : `Slide 1 must say "${b.standing_label}".`);

  const reportNums = new Set([...b.sources.map((s) => s.headline), ...(b.related ?? []).map((r) => r.headline)].flatMap(numbers));
  const opinion = slides.filter((s) => s.role === "consequences" || s.role === "follow").map((s) => s.text).join(" ");
  const loose = [...new Set(numbers(opinion).filter((n) => !reportNums.has(n)))];
  add("numbers", loose.length === 0, false, loose.length ? `Slides 4–5 use ${loose.join(", ")}, which no report headline contains. Check it's not an invented fact.` : "No new figures in the character's part.");
  return out;
}

export const blocked = (checks: Check[]) => checks.some((c) => !c.ok && c.block);

/** The whole carousel as plain text, for copying into the image tool or a caption. */
export function carouselText(slides: Slide[]): string {
  return slides.map((s, i) => `Slide ${i + 1}\n${s.text.trim()}`).join("\n\n");
}

/** Read the writer's JSON answer: { headline?, consequences, follow }. */
export function readWriterAnswer(text: string): { headline: string | null; consequences: string; follow: string; why: unknown } | null {
  const a = text.indexOf("{"), z = text.lastIndexOf("}");
  if (a < 0 || z <= a) return null;
  try {
    const d = JSON.parse(text.slice(a, z + 1)) as Record<string, unknown>;
    const consequences = typeof d.consequences === "string" ? d.consequences.trim() : "";
    const follow = typeof d.follow === "string" ? d.follow.trim() : "";
    if (!consequences || !follow) return null;
    return { headline: typeof d.headline === "string" && d.headline.trim() ? d.headline.trim() : null, consequences, follow, why: d.why };
  } catch { return null; }
}
