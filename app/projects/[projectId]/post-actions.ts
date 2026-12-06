"use server";
// Character posts (Instagram carousels, text only). Writing a draft is one model call (Claude
// Sonnet, about 1–2 cents, from the film's AI budget). Editing, checking, approving and
// rejecting are plain data work; the checks are Studio's code. Nothing is published.
import { revalidatePath } from "next/cache";
import { aiConfigured } from "@/lib/ai/configured";
import { friendlyError } from "@/lib/errors";
import { supabaseServer } from "@/lib/supabase/server";
import { roleOf } from "@/lib/characters/roles";
import { loadStates } from "@/lib/characters/state";
import { characterDescription } from "@/lib/characters/describe";
import { loadWorldStories } from "@/lib/posts/data";
import { runPost } from "@/lib/posts/run";
import { loadPostContext } from "@/lib/posts/context";
import { bundleOf, checkCarousel, SLIDE_ROLES, type Slide, type StoryBundle } from "@/lib/posts/carousel";


type R = { ok: true; id?: string; note?: string } | { ok: false; error: string };
const fail = (e: { code?: string; message?: string } | null): R => ({ ok: false, error: friendlyError(e).message });
const touch = (projectId: string) => revalidatePath(`/projects/${projectId}/posts`);

/** A character writes a carousel about one World story. */
export async function writePost(input: { projectId: string; characterId: string; storyKey: string }): Promise<R> {
  if (!aiConfigured()) return { ok: false, error: "Writing posts isn't set up on this server." };
  const sb = await supabaseServer();
  const { stories, outlets } = await loadWorldStories(sb, input.projectId);
  const story = stories.find((s) => s.key === input.storyKey);
  if (!story) return { ok: false, error: "That story isn't in the World anymore. Choose another." };
  const { data: who } = await sb.from("entities").select("name").eq("id", input.characterId).eq("project_id", input.projectId).maybeSingle();
  if (!who) return { ok: false, error: "Character not found." };
  const { data: profRow } = await sb.from("character_profiles").select("confirmed").eq("entity_id", input.characterId).maybeSingle();
  const profile = (profRow?.confirmed ?? {}) as Record<string, string>;
  // Everything the post is correlated with: profile, reaction rules, their bubble, the mood
  // judge's calls, related World stories, their own research, accepted impressions, connections.
  const context = await loadPostContext(sb, { projectId: input.projectId, characterId: input.characterId, name: String(who.name), profile, story, stories });
  const bundle = { ...bundleOf(story), related: context.related_world_stories };
  const { data: runId, error } = await sb.rpc("post_request", { p_project: input.projectId, p_character: input.characterId, p_story: bundle });
  if (error) return fail(error);
  const [{ data: ent }, { data: ver }] = await Promise.all([
    sb.from("entities").select("name, metadata").eq("id", input.characterId).single(),
    sb.from("versions").select("content").eq("entity_id", input.characterId).order("version_number", { ascending: false }).limit(1).maybeSingle(),
  ]);
  // Present day: how they're doing now (posting about today's news doesn't change what they
  // know or feel inside the film).
  const state = (await loadStates(sb, input.projectId, [{ id: input.characterId, role: roleOf((ent?.metadata ?? null) as Record<string, unknown> | null),
    stressVoice: profile.stress_voice, pressure: profile.pressure }])).get(input.characterId) ?? null;
  const content = (ver?.content ?? {}) as Record<string, unknown>;
  const r = await runPost(String(runId), {
    name: String(ent?.name ?? "The character"),
    description: characterDescription(content),
    profile, bundle, knownOutlets: outlets, state, context,
  });
  touch(input.projectId);
  return r.ok ? { ok: true, id: r.postId, note: "Draft ready. Read the checks, edit anything, then approve." } : { ok: false, error: r.error };
}

/** Save her edits; the checks are worked out again by Studio's code. */
export async function editPost(input: { projectId: string; postId: string; texts: string[]; version: number }): Promise<R> {
  const sb = await supabaseServer();
  const { data: post } = await sb.from("character_posts").select("story").eq("id", input.postId).eq("project_id", input.projectId).maybeSingle();
  if (!post) return { ok: false, error: "Post not found." };
  if (input.texts.length !== SLIDE_ROLES.length) return { ok: false, error: "A carousel has five slides." };
  const slides: Slide[] = SLIDE_ROLES.map((role, i) => ({ role, text: String(input.texts[i] ?? "").slice(0, 2000) }));
  const { outlets } = await loadWorldStories(sb, input.projectId);
  const checks = checkCarousel(slides, post.story as StoryBundle, outlets);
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
