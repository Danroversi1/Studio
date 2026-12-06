// Reads for the Posts desk (as the signed-in user; RLS applies). No model.
import { supabaseServer } from "../supabase/server";
import { groupStories, headlineOf, type Story } from "../knowledge/stories";
import { roleOf, type CastRole } from "../characters/roles";
import type { Check, Slide, StoryBundle } from "./carousel";
import type { Turn } from "./conversation";
import type { Audience } from "./audience";
import type { Critique, DuetSlide } from "./duet";

type Db = Awaited<ReturnType<typeof supabaseServer>>;

/** The film's World stories (news reports grouped by code), newest first, plus every outlet seen. */
export async function loadWorldStories(sb: Db, projectId: string): Promise<{ stories: Story[]; outlets: string[] }> {
  const { data: world } = await sb.from("knowledge_collections").select("id").eq("project_id", projectId).eq("kind", "world").is("archived_at", null).maybeSingle();
  if (!world) return { stories: [], outlets: [] };
  const { data: members } = await sb.from("knowledge_collection_members").select("source_id, item_id").eq("collection_id", world.id);
  const m = (members ?? []) as { source_id: string | null; item_id: string | null }[];
  const sourceIds = [...new Set(m.map((x) => x.source_id).filter(Boolean))] as string[];
  const itemIds = [...new Set(m.map((x) => x.item_id).filter(Boolean))] as string[];
  if (!sourceIds.length && !itemIds.length) return { stories: [], outlets: [] };
  const { data: sources } = await sb.from("knowledge_sources").select("id, adapter").eq("project_id", projectId).is("archived_at", null);
  const adapter = new Map(((sources ?? []) as { id: string; adapter: string | null }[]).map((s) => [s.id, s.adapter]));
  const or = [sourceIds.length ? `source_id.in.(${sourceIds.join(",")})` : "", itemIds.length ? `id.in.(${itemIds.join(",")})` : ""].filter(Boolean).join(",");
  const { data: items } = await sb.from("knowledge_items").select("id, source_id, title, url, outlet, published_at, retrieved_at, verification, story_key")
    .eq("project_id", projectId).is("archived_at", null).or(or)
    .order("published_at", { ascending: false, nullsFirst: false }).limit(700);
  const rows = ((items ?? []) as { id: string; source_id: string; title: string; url: string | null; outlet: string | null; published_at: string | null; retrieved_at: string; verification: string; story_key: string | null }[])
    .filter((i) => adapter.has(i.source_id) && adapter.get(i.source_id) !== "weather");
  const stories = groupStories(rows.map((i) => ({ ...i, reaction: adapter.get(i.source_id) === "hn" })));
  const outlets = [...new Set(rows.filter((i) => adapter.get(i.source_id) !== "hn").map((i) => headlineOf(i).outlet).filter(Boolean))] as string[];
  return { stories, outlets };
}

export interface PostRow {
  id: string; character_id: string; partner_id: string | null; extra_ids: string[] | null; format: "carousel" | "conversation" | "dialogue"; story_key: string; story: StoryBundle;
  /** Carousel: five slides. Conversation: six turns (with speaker and name). */
  slides: (Slide | Turn | DuetSlide)[]; checks: Check[];
  voice: { stress?: string; mood?: string; as_of?: string; why?: string[]; drew_on?: Record<string, number | boolean>; drew_on_partner?: Record<string, number | boolean>;
    speakers?: { name: string; stress?: string; mood?: string }[];
    aims?: { name: string; aim: string }[]; temperature?: string; source_note?: string; cta?: string;
    caption?: string; alt_text?: string[]; source_notes?: string; direction?: string; first_draft?: DuetSlide[] | null;
    trail?: { step: string; provider: string; model: string; at: string; note?: string }[]; critique?: Critique | null;
    roles?: { name: string; purpose: string; goal: string }[]; tension?: string; cast?: string[];
    sources?: { outlets: string[]; url: string | null; date: string }[];
    audience?: { id: string; name: string } | null; ideas?: string[] }; status: "draft" | "approved" | "rejected"; version: number; model: string | null; created_at: string;
}

export async function getPostsDesk(projectId: string) {
  const sb = await supabaseServer();
  const [{ stories }, { data: chars }, { data: posts }, { data: auds }] = await Promise.all([
    loadWorldStories(sb, projectId),
    sb.from("entities").select("id, name, metadata").eq("project_id", projectId).eq("kind", "character").is("archived_at", null).neq("status", "archived").order("name"),
    sb.from("character_posts").select("id, character_id, partner_id, extra_ids, format, story_key, story, slides, checks, voice, status, version, model, created_at").eq("project_id", projectId).order("created_at", { ascending: false }).limit(60),
    sb.from("post_audiences").select("id, name, profile, updated_at").eq("project_id", projectId).is("archived_at", null).order("created_at"),
  ]);
  const charRows = (chars ?? []) as { id: string; name: string; metadata: Record<string, unknown> | null }[];
  const { data: profs } = charRows.length
    ? await sb.from("character_profiles").select("entity_id, confirmed").in("entity_id", charRows.map((c) => c.id))
    : { data: [] };
  const voiced = new Set(((profs ?? []) as { entity_id: string; confirmed: Record<string, string> | null }[])
    .filter((p) => !!(p.confirmed?.writing?.trim() || p.confirmed?.samples?.trim() || p.confirmed?.voice?.trim())).map((p) => p.entity_id));
  // Developed characters first (two characters can share a name; the role tells them apart).
  const characters = charRows.map((c) => ({ id: c.id, name: c.name, role: roleOf(c.metadata) as CastRole | null, hasVoice: voiced.has(c.id) }))
    .sort((x, y) => Number(!!y.role) - Number(!!x.role) || x.name.localeCompare(y.name));
  return { stories: stories.slice(0, 80), characters, posts: (posts ?? []) as PostRow[], audiences: (auds ?? []) as Audience[] };
}
