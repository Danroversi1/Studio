// What a character's post is correlated with, beyond the story itself. Pure (unit-tested): no
// model, no network. The loader (lib/posts/context.ts) fills this from the film's data; the
// writer gets all of it and must say which parts it used.
import { storyWords, STANDING_LABEL, type Story } from "../knowledge/stories";

export interface RelatedStory { headline: string; standing: string; outlets: string[]; date: string }

export interface PostContext {
  /** Every profile field she has confirmed (wants, fears, beliefs, expertise, voice, what they hide…). */
  profile: Record<string, string>;
  /** "How {name} reacts" rules plus the world's pressures, as sentences. */
  reaction_rules: string[];
  coverage: {
    pays_attention_to: string[]; avoids: string[];
    /** Whether this story was in the news that reached them. */
    this_story_reached_them: boolean;
    reached_them_recently: { headline: string; outlet: string; day: string }[];
  };
  /** How the latest judged day's news sat with their rules (the mood judge's calls). */
  how_recent_news_sat_with_them: { headline: string; rule: string; sits: "in tune" | "at odds"; reason: string }[];
  /** Other World stories about the same people or subjects. */
  related_world_stories: RelatedStory[];
  /** Research from their own knowledge collections that matches this story. */
  own_knowledge: { title: string; collection: string; purpose: string; excerpt: string }[];
  /** Impressions of World items she accepted for this character. */
  accepted_impressions: { about: string; text: string }[];
  /** Their connections on the Connections desk ("Johnny — mentor of — Marie"). */
  connections: string[];
}

/** Other stories sharing at least two meaningful words with this one: most shared first, then newest. */
export function relatedStories(story: Pick<Story, "key" | "headline">, all: Story[], limit = 5): RelatedStory[] {
  const mine = new Set(storyWords(story.headline));
  return all.filter((s) => s.key !== story.key)
    .map((s) => ({ s, shared: storyWords(s.headline).filter((w) => mine.has(w)).length }))
    .filter((x) => x.shared >= 2)
    .sort((a, b) => b.shared - a.shared || Date.parse(b.s.latest) - Date.parse(a.s.latest))
    .slice(0, limit)
    .map(({ s }) => ({ headline: s.headline, standing: STANDING_LABEL[s.standing], outlets: s.outlets.slice(0, 4), date: s.first.slice(0, 10) }));
}

/** Search terms for a character's own research: the story's words. */
export const storyTerms = (headline: string) => storyWords(headline).slice(0, 20);

/** What the post drew on, in counts, for the record and the desk. */
export function drewOn(c: PostContext) {
  return {
    profile_fields: Object.keys(c.profile).length, reaction_rules: c.reaction_rules.length,
    coverage_items: c.coverage.reached_them_recently.length, story_reached_them: c.coverage.this_story_reached_them,
    mood_calls: c.how_recent_news_sat_with_them.length, related_stories: c.related_world_stories.length,
    own_knowledge: c.own_knowledge.length, impressions: c.accepted_impressions.length, connections: c.connections.length,
  };
}

/** The writer's own account of what shaped the post: short lines only. */
export function cleanWhy(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((x): x is string => typeof x === "string" && !!x.trim()).map((x) => x.trim().replace(/\s+/g, " ").slice(0, 220)).slice(0, 7);
}

const overlap = (text: string, words: Set<string>) => storyWords(text).filter((w) => words.has(w)).length;

/**
 * The small packet a drafting model gets about ONE character for ONE story: who they are, plus
 * only the rules, coverage, mood calls and connections that bear on this story or this
 * pairing. Nothing about other characters, and never the whole project.
 */
export function packet(c: PostContext, storyText: string, partnerName: string): PostContext {
  const words = new Set(storyWords(storyText));
  const top = <T>(items: T[], text: (x: T) => string, keep: number, floor: number) => {
    const ranked = items.map((x, i) => ({ x, i, n: overlap(text(x), words) })).sort((p, q) => q.n - p.n || p.i - q.i);
    const hit = ranked.filter((r) => r.n > 0).slice(0, keep);
    return (hit.length >= floor ? hit : ranked.slice(0, Math.max(floor, hit.length))).map((r) => r.x);
  };
  return {
    profile: c.profile,
    reaction_rules: top(c.reaction_rules, (r) => r, 8, 4),
    coverage: { ...c.coverage, reached_them_recently: top(c.coverage.reached_them_recently, (i) => i.headline, 4, 0) },
    how_recent_news_sat_with_them: top(c.how_recent_news_sat_with_them, (m) => `${m.headline} ${m.rule}`, 3, 0),
    related_world_stories: c.related_world_stories.slice(0, 3),
    own_knowledge: c.own_knowledge.slice(0, 3),
    accepted_impressions: c.accepted_impressions.slice(0, 2),
    connections: [...c.connections.filter((x) => x.includes(partnerName)), ...c.connections.filter((x) => !x.includes(partnerName)).slice(0, 3)],
  };
}
