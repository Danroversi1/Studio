"use server";
// Character posts, text only: a carousel (one character) or a conversation (two characters).
// Writing a draft is one model call (Claude Haiku, well under a cent, from the film's AI
// budget). Editing, checking, approving and rejecting are plain data work; the checks are
// Studio's code. Nothing is published.
import { revalidatePath } from "next/cache";
import { aiConfigured } from "@/lib/ai/configured";
import { friendlyError } from "@/lib/errors";
import { supabaseServer } from "@/lib/supabase/server";
import { roleOf } from "@/lib/characters/roles";
import { loadStates } from "@/lib/characters/state";
import { characterDescription } from "@/lib/characters/describe";
import { loadWorldStories } from "@/lib/posts/data";
import { runConversation, runPost } from "@/lib/posts/run";
import { loadPostContext } from "@/lib/posts/context";
import { bundleOf, checkCarousel, SLIDE_ROLES, type Slide, type StoryBundle } from "@/lib/posts/carousel";
import { checkConversation, TURN_ROLES, type Turn } from "@/lib/posts/conversation";
import type { Story } from "@/lib/knowledge/stories";

type R = { ok: true; id?: string; note?: string } | { ok: false; error: string };
type Db = Awaited<ReturnType<typeof supabaseServer>>;
const fail = (e: { code?: string; message?: string } | null): R => ({ ok: false, error: friendlyError(e).message });
const touch = (projectId: string) => revalidatePath(`/projects/${projectId}/posts`);

/** Everything about one character that a post is correlated with. */
async function loadWho(sb: Db, projectId: string, characterId: string, story: Story, stories: Story[]) {
  const [{ data: ent }, { data: ver }, { data: prof }] = await Promise.all([
    sb.from("entities").select("name, metadata").eq("id", characterId).eq("project_id", projectId).maybeSingle(),
    sb.from("versions").select("content").eq("entity_id", characterId).order("version_number", { ascending: false }).limit(1).maybeSingle(),
    sb.from("character_profiles").select("confirmed").eq("entity_id", characterId).maybeSingle(),
  ]);
  if (!ent) return null;
  const profile = (prof?.confirmed ?? {}) as Record<string, string>;
  const name = String(ent.name);
  const context = await loadPostContext(sb, { projectId, characterId, name, profile, story, stories });
  // Present day: how they're doing now (posting changes nothing in the film).
  const state = (await loadStates(sb, projectId, [{ id: characterId, role: roleOf((ent.metadata ?? null) as Record<string, unknown> | null),
    stressVoice: profile.stress_voice, pressure: profile.pressure }])).get(characterId) ?? null;
  return { id: characterId, name, profile, description: characterDescription((ver?.content ?? {}) as Record<string, unknown>), state, context };
}

/** A character writes a carousel, or two characters talk, about one World story. */
export async function writePost(input: { projectId: string; characterId: string; storyKey: string; format?: "carousel" | "conversation"; partnerId?: string | null; deep?: boolean }): Promise<R> {
  if (!aiConfigured()) return { ok: false, error: "Writing posts isn't set up on this server." };
  const format = input.format === "conversation" ? "conversation" : "carousel";
  if (format === "conversation" && (!input.partnerId || input.partnerId === input.characterId)) return { ok: false, error: "Choose a second character for the conversation." };
  const sb = await supabaseServer();
  const { stories, outlets } = await loadWorldStories(sb, input.projectId);
  const story = stories.find((s) => s.key === input.storyKey);
  if (!story) return { ok: false, error: "That story isn't in the World anymore. Choose another." };
  const a = await loadWho(sb, input.projectId, input.characterId, story, stories);
  if (!a) return { ok: false, error: "Character not found." };
  const b = format === "conversation" ? await loadWho(sb, input.projectId, input.partnerId!, story, stories) : null;
  if (format === "conversation" && !b) return { ok: false, error: "The second character wasn't found." };
  const related = a.context.related_world_stories;
  const bundle: StoryBundle = { ...bundleOf(story), related };
  const { data: runId, error } = await sb.rpc("post_request", { p_project: input.projectId, p_character: input.characterId, p_story: bundle,
    p_format: format, p_partner: b?.id ?? null });
  if (error) return fail(error);
  const r = b
    ? await runConversation(String(runId), {
        a, b, bundle, knownOutlets: outlets,
        // How the two are connected on the Connections desk.
        between: a.context.connections.filter((c) => c.includes(b.name)), deep: !!input.deep,
      })
    : await runPost(String(runId), { name: a.name, description: a.description, profile: a.profile, bundle, knownOutlets: outlets, state: a.state, context: a.context });
  touch(input.projectId);
  return r.ok ? { ok: true, id: r.postId, note: "Draft ready. Read the checks, edit anything, then approve." } : { ok: false, error: r.error };
}

/** Save her edits; the checks are worked out again by Studio's code. */
export async function editPost(input: { projectId: string; postId: string; texts: string[]; version: number }): Promise<R> {
  const sb = await supabaseServer();
  const { data: post } = await sb.from("character_posts").select("story, slides, format").eq("id", input.postId).eq("project_id", input.projectId).maybeSingle();
  if (!post) return { ok: false, error: "Post not found." };
  const { outlets } = await loadWorldStories(sb, input.projectId);
  const text = (i: number) => String(input.texts[i] ?? "").trim().slice(0, 2000);
  let slides: Slide[] | Turn[];
  let checks;
  if (post.format === "conversation") {
    if (input.texts.length !== TURN_ROLES.length) return { ok: false, error: "A conversation has six turns." };
    slides = (post.slides as Turn[]).map((t, i) => ({ ...t, text: text(i) }));
    checks = checkConversation(slides, post.story as StoryBundle, outlets);
  } else {
    if (input.texts.length !== SLIDE_ROLES.length) return { ok: false, error: "A carousel has five slides." };
    slides = SLIDE_ROLES.map((role, i) => ({ role, text: text(i) }));
    checks = checkCarousel(slides, post.story as StoryBundle, outlets);
  }
  const { error } = await sb.rpc("post_edit", { p_project: input.projectId, p_post: input.postId, p_slides: slides, p_checks: checks, p_version: input.version });
  if (error) return fail(error);
  touch(input.projectId);
  return { ok: true, note: checks.some((c) => !c.ok && c.block) ? "Saved. Some checks still need fixing before you can approve." : "Saved. The checks pass." };
}

export async function decidePost(input: { projectId: string; postId: string; status: "approved" | "rejected" | "draft" }): Promise<R> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("post_decide", { p_project: input.projectId, p_post: input.postId, p_status: input.status });
  if (error) return fail(error);
  touch(input.projectId);
  return { ok: true, note: input.status === "approved" ? "Approved. Copy the text when you're ready to make the images." : input.status === "rejected" ? "Set aside." : "Back to draft." };
}
