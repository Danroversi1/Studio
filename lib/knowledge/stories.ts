// Stories: which World reports are about the same thing, who reported it, and how sure the
// reporting sounds. Pure and deterministic (unit-tested): no model, no network. A story is
// only a way of reading the reports; nothing here is stored except her own corrections
// (story_key on a report: "merge:<id>" or "solo:<id>").
//
//   same story  = headlines share enough of their meaningful words, and the reports are no
//                 more than WINDOW_HOURS apart
//   outlets     = the distinct publishers of a story's news reports (discussions are
//                 reactions, never sources)
//   standing    = what Studio can honestly say from the reports alone. It never says
//                 "confirmed" by itself: only she can, by marking a report Checked.

export const WINDOW_HOURS = 72;
export const SAME_STORY = 0.5;

export type Standing = "disputed" | "confirmed" | "rumor" | "reported" | "single";
export const STANDING_LABEL: Record<Standing, string> = {
  disputed: "Disputed",
  confirmed: "Checked by you",
  rumor: "Unconfirmed: a rumor or allegation",
  reported: "Reported by several outlets",
  single: "One outlet so far",
};
export const STANDING_HINT: Record<Standing, string> = {
  disputed: "You marked a report of this story as disputed.",
  confirmed: "You marked a report of this story as checked.",
  rumor: "The headlines themselves say it isn't confirmed (rumor, reportedly, allegedly, sources say…).",
  reported: "More than one outlet reports it. That is not the same as confirmed.",
  single: "Only one outlet reports it so far.",
};

export interface StoryInput {
  id: string; title: string; url: string | null; outlet?: string | null; published_at: string | null; retrieved_at: string;
  verification?: string; story_key?: string | null;
  /** A discussion about the news (e.g. Hacker News), not a report of it. */
  reaction?: boolean;
}
export interface StoryReport { id: string; headline: string; outlet: string | null; url: string | null; at: string; dated: boolean; reaction: boolean }
export interface Story {
  /** Stable for the same set of reports: the earliest report's id. */
  key: string;
  headline: string;
  reports: StoryReport[];      // news reports, earliest first
  reactions: StoryReport[];    // discussions about it
  outlets: string[];           // distinct, in order of first report
  first: string; latest: string;
  standing: Standing;
  /** She merged or split something in this story. */
  corrected: boolean;
}

/** Google News titles end with " - Outlet"; split them so the outlet stands apart. */
export function splitOutlet(title: string): { headline: string; outlet: string | null } {
  const m = /^(.*\S)\s+[-–—]\s+([^-–—]{2,60})$/.exec(title);
  return m ? { headline: m[1], outlet: m[2].trim() } : { headline: title, outlet: null };
}

/** The headline without its outlet ending, and the outlet (the stored one wins). */
export function headlineOf(i: Pick<StoryInput, "title" | "outlet">): { headline: string; outlet: string | null } {
  const stored = i.outlet?.trim() || null;
  if (stored && i.title.toLowerCase().endsWith(stored.toLowerCase())) {
    const cut = i.title.slice(0, i.title.length - stored.length).replace(/\s*[-–—|:]\s*$/, "").trim();
    if (cut) return { headline: cut, outlet: stored };
  }
  const s = splitOutlet(i.title);
  return { headline: s.headline, outlet: stored ?? s.outlet };
}

const STOP = new Set(("a an and are as at be been but by for from has have he her his how in into is it its of on or she that the their they this to was "
  + "were what when where which who why will with after amid over new says say said report reports reported reportedly news update updates live "
  + "about more than not you your our out up can could may might would should just now today week year years").split(" "));

/** The meaningful words of a headline (lowercase, light plural folding). */
export function storyWords(headline: string): string[] {
  const out = new Set<string>();
  for (const raw of headline.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[’']s\b/g, "").split(/[^\p{L}\p{N}]+/u)) {
    if (!raw || STOP.has(raw)) continue;
    if (raw.length < 3 && !/^\d+$/.test(raw) && !/^(ai|eu|us|uk|un)$/.test(raw)) continue;
    const w = raw.length > 4 && raw.endsWith("ies") ? `${raw.slice(0, -3)}y` : raw.length > 3 && raw.endsWith("s") && !raw.endsWith("ss") ? raw.slice(0, -1) : raw;
    out.add(w);
  }
  return [...out];
}

/** 0–1: how much two headlines share (the smaller headline's share of words, needing at least three in common). */
export function sameness(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0;
  const B = new Set(b);
  const shared = a.filter((w) => B.has(w)).length;
  if (shared < 3) return 0;
  const jaccard = shared / (a.length + b.length - shared);
  const overlap = shared / Math.min(a.length, b.length);
  return Math.max(jaccard, overlap * 0.8);
}

const HEDGE = /\b(rumou?rs?|rumou?red|reportedly|allegedly|alleged|unconfirmed|unverified|speculation|speculates?|sources? (say|says|said|claim|claims)|said to be|leak(s|ed)?|purported(ly)?)\b/i;
/** Does the headline itself say the news isn't confirmed? */
export const soundsUnconfirmed = (headline: string) => HEDGE.test(headline);

export function standingOf(reports: { headline: string; outlet: string | null }[], verifications: (string | undefined)[]): Standing {
  if (verifications.includes("disputed")) return "disputed";
  if (verifications.includes("checked")) return "confirmed";
  const hedged = reports.filter((r) => soundsUnconfirmed(r.headline)).length;
  if (reports.length && hedged * 2 >= reports.length) return "rumor";
  const outlets = new Set(reports.map((r) => (r.outlet ?? "").toLowerCase()).filter(Boolean));
  return outlets.size >= 2 ? "reported" : "single";
}

/** Group reports into stories. Deterministic for the same input, whatever its order. */
export function groupStories(items: StoryInput[]): Story[] {
  type Row = { i: StoryInput; headline: string; outlet: string | null; words: string[]; t: number; dated: boolean };
  const rows: Row[] = items.map((i) => {
    const h = i.reaction ? { headline: i.title, outlet: null } : headlineOf(i);
    const t = Date.parse(i.published_at ?? i.retrieved_at);
    return { i, headline: h.headline, outlet: h.outlet, words: storyWords(h.headline), t: Number.isFinite(t) ? t : 0, dated: !!i.published_at };
  }).sort((a, b) => a.t - b.t || a.i.id.localeCompare(b.i.id));

  const groups: { seed: Row; rows: Row[]; merge: string | null }[] = [];
  const byMerge = new Map<string, number>();
  // News reports first (they define the stories), then reactions attach to the closest one.
  for (const r of [...rows.filter((x) => !x.i.reaction), ...rows.filter((x) => x.i.reaction)]) {
    const key = r.i.story_key ?? null;
    if (key?.startsWith("merge:")) {
      const at = byMerge.get(key);
      if (at !== undefined) { groups[at].rows.push(r); continue; }
    }
    let best = -1, bestScore = 0;
    if (!key) {
      groups.forEach((g, n) => {
        if (g.seed.i.story_key?.startsWith("solo:")) return;
        if (Math.abs(r.t - g.seed.t) > WINDOW_HOURS * 3_600_000) return;
        const sc = sameness(r.words, g.seed.words);
        if (sc >= SAME_STORY && sc > bestScore) { best = n; bestScore = sc; }
      });
    }
    if (best >= 0) { groups[best].rows.push(r); continue; }
    if (r.i.reaction && !key) continue; // a discussion about nothing she follows as news: not a story
    groups.push({ seed: r, rows: [r], merge: key?.startsWith("merge:") ? key : null });
    if (key?.startsWith("merge:")) byMerge.set(key, groups.length - 1);
  }

  return groups.map((g) => {
    const sorted = [...g.rows].sort((a, b) => a.t - b.t || a.i.id.localeCompare(b.i.id));
    const toReport = (r: Row): StoryReport => ({ id: r.i.id, headline: r.headline, outlet: r.outlet, url: r.i.url, at: new Date(r.t).toISOString(), dated: r.dated, reaction: !!r.i.reaction });
    const reports = sorted.filter((r) => !r.i.reaction).map(toReport);
    const reactions = sorted.filter((r) => r.i.reaction).map(toReport);
    const lead = reports[0] ?? reactions[0];
    const outlets: string[] = [];
    for (const r of reports) if (r.outlet && !outlets.some((o) => o.toLowerCase() === r.outlet!.toLowerCase())) outlets.push(r.outlet);
    return {
      key: lead.id, headline: lead.headline, reports, reactions, outlets,
      first: lead.at, latest: new Date(Math.max(...sorted.map((r) => r.t))).toISOString(),
      standing: standingOf(reports, sorted.map((r) => r.i.verification)),
      corrected: sorted.some((r) => !!r.i.story_key),
    };
  }).sort((a, b) => Date.parse(b.latest) - Date.parse(a.latest) || a.key.localeCompare(b.key));
}
