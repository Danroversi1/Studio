// SERVER. Gathers everything a character's post is correlated with (as the signed-in user; RLS
// applies). No model. Present day: this reads how they are NOW and changes nothing in the film.
import type { supabaseServer } from "../supabase/server";
import { ruleSentence } from "../sim/rules";
import type { Story } from "../knowledge/stories";
import { relatedStories, storyTerms, type PostContext } from "./correlate";

type Db = Awaited<ReturnType<typeof supabaseServer>>;
const cut = (s: unknown, n: number) => String(s ?? "").replace(/\r/g, "").trim().slice(0, n);

export async function loadPostContext(sb: Db, input: {
  projectId: string; characterId: string; name: string; profile: Record<string, string>; story: Story; stories: Story[];
}): Promise<PostContext> {
  const { projectId, characterId, name, story } = input;
  const [{ data: rules }, { data: bubble }, { data: snaps }, { data: mood }, { data: links }, { data: imps }, { data: board }, { data: ents }] = await Promise.all([
    sb.from("sim_rules").select("family, character_id, when_text, stress, happiness, tend_text, relief_text").eq("project_id", projectId).eq("enabled", true).is("archived_at", null).limit(200),
    sb.from("character_bubbles").select("topics, avoid").eq("character_id", characterId).maybeSingle(),
    sb.from("bubble_snapshots").select("run_date, items").eq("character_id", characterId).order("run_date", { ascending: false }).limit(3),
    sb.from("mood_days").select("day, judgments, payload").eq("character_id", characterId).in("status", ["scored", "judged"]).order("day", { ascending: false }).limit(4),
    sb.from("character_knowledge").select("collection_id, purpose, knowledge_collections(name, kind)").eq("project_id", projectId).eq("character_id", characterId).is("archived_at", null),
    sb.from("character_impressions").select("item_id, text, knowledge_items(title)").eq("project_id", projectId).eq("character_id", characterId).eq("status", "accepted").order("decided_at", { ascending: false }).limit(12),
    sb.from("story_board_links").select("from_key, to_key, label").eq("project_id", projectId).limit(300),
    sb.from("entities").select("id, name").eq("project_id", projectId).is("archived_at", null).limit(400),
  ]);

  // How they react: their own rules first, then the world's pressures.
  type Rule = Parameters<typeof ruleSentence>[0] & { character_id: string | null };
  const rs = (rules ?? []) as Rule[];
  const reaction_rules = [
    ...rs.filter((r) => r.family === "character" && r.character_id === characterId).slice(0, 30).map((r) => ruleSentence(r, name)),
    ...rs.filter((r) => r.family === "world" || r.family === "periphery").slice(0, 8).map((r) => ruleSentence(r, null)),
  ].map((s) => cut(s, 300));

  // Their bubble: what they follow and avoid, and what reached them lately.
  const reportIds = new Set([...story.reports, ...story.reactions].map((r) => r.id));
  type SnapItem = { item_id: string; title: string; source: string };
  const snapRows = (snaps ?? []) as { run_date: string; items: SnapItem[] }[];
  const reached = snapRows.flatMap((s) => (s.items ?? []).map((i) => ({ ...i, day: s.run_date })));
  const coverage = {
    pays_attention_to: ((bubble?.topics ?? []) as string[]).slice(0, 12), avoids: ((bubble?.avoid ?? []) as string[]).slice(0, 12),
    this_story_reached_them: reached.some((i) => reportIds.has(i.item_id)),
    reached_them_recently: reached.slice(0, 10).map((i) => ({ headline: cut(i.title, 200), outlet: cut(i.source, 60), day: i.day })),
  };

  // How recent news sat with their rules (the mood judge's calls on the latest judged days).
  type MoodRow = { day: string; judgments: { item_key: string; rule_id: string; relation: number; reason: string }[]; payload: { rules?: { id: string; text: string }[]; items?: { key: string; title: string }[] } };
  const how_recent_news_sat_with_them = ((mood ?? []) as MoodRow[]).flatMap((d) => (d.judgments ?? []).map((j) => ({
    headline: cut(d.payload?.items?.find((i) => i.key === j.item_key)?.title, 200), rule: cut(d.payload?.rules?.find((r) => r.id === j.rule_id)?.text, 300),
    sits: (j.relation > 0 ? "in tune" : "at odds") as "in tune" | "at odds", reason: cut(j.reason, 200),
  }))).filter((x) => x.headline && x.rule).slice(0, 6);

  // Their own knowledge collections (not the World, not director-only), searched with the story's words.
  type Link = { collection_id: string; purpose: string; knowledge_collections: { name: string; kind: string | null } | null };
  const mine = ((links ?? []) as unknown as Link[]).filter((l) => l.purpose !== "director_only" && l.knowledge_collections?.kind !== "world");
  const own_knowledge: PostContext["own_knowledge"] = [];
  const terms = storyTerms(story.headline);
  for (const l of mine.slice(0, 6)) {
    if (own_knowledge.length >= 4 || !terms.length) break;
    const { data: hits } = await sb.rpc("kb_search", { p_project: projectId, p_collections: [l.collection_id], p_terms: terms, p_limit: 3 });
    const ids = ((hits ?? []) as { item_id: string }[]).map((h) => h.item_id).filter((id) => !reportIds.has(id));
    if (!ids.length) continue;
    const { data: items } = await sb.from("knowledge_items").select("id, title, content").in("id", ids);
    for (const i of (items ?? []) as { id: string; title: string; content: string }[]) {
      if (own_knowledge.length >= 4) break;
      own_knowledge.push({ title: cut(i.title, 200), collection: l.knowledge_collections?.name ?? "", purpose: l.purpose, excerpt: cut(i.content, 500) });
    }
  }

  // Accepted impressions: of this story's reports first, then their most recent.
  type Imp = { item_id: string; text: string; knowledge_items: { title: string } | null };
  const impRows = (imps ?? []) as unknown as Imp[];
  const accepted_impressions = [...impRows.filter((i) => reportIds.has(i.item_id)), ...impRows.filter((i) => !reportIds.has(i.item_id))]
    .slice(0, 3).map((i) => ({ about: cut(i.knowledge_items?.title, 200), text: cut(i.text, 700) }));

  // Connections: labelled strings on the board that touch this character.
  const nameOf = new Map(((ents ?? []) as { id: string; name: string }[]).map((e) => [`e:${e.id}`, e.name]));
  const me = `e:${characterId}`;
  const connections = ((board ?? []) as { from_key: string; to_key: string; label: string | null }[])
    .filter((l) => (l.from_key === me || l.to_key === me) && nameOf.has(l.from_key) && nameOf.has(l.to_key))
    .map((l) => `${nameOf.get(l.from_key)} — ${l.label?.trim() || "connected to"} — ${nameOf.get(l.to_key)}`).slice(0, 12);

  const profile = Object.fromEntries(Object.entries(input.profile).filter(([, v]) => typeof v === "string" && v.trim()).map(([k, v]) => [k, cut(v, 700)]));
  return { profile, reaction_rules, coverage, how_recent_news_sat_with_them, related_world_stories: relatedStories(story, input.stories), own_knowledge, accepted_impressions, connections };
}
