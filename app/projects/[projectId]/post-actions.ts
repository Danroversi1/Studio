"use server";
// Character posts, text only: a carousel (one character), a conversation (two characters,
// Claude Haiku), or a news carousel (two characters; OpenAI drafts, Claude edits, one revision).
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
import { runDuet } from "@/lib/posts/duet-run";
import { cleanAudience, type Audience } from "@/lib/posts/audience";
import { openaiConfigured } from "@/lib/ai/openai";
import { altText, buildCaption, checkDuet, FICTION_LABEL, manualBundle, type DuetSlide } from "@/lib/posts/duet";
import { DEFAULT_CTA } from "@/lib/posts/conversation";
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

export type ManualStory = { headline: string; sources: { outlet: string; url?: string; date?: string }[]; status?: string; notes?: string };
type Format = "carousel" | "conversation" | "dialogue";

/** A character writes a carousel, or two characters talk, about one World story (or one she typed in). */
export async function writePost(input: { projectId: string; characterId: string; storyKey?: string | null; manual?: ManualStory | null; notes?: string;
  format?: Format; partnerId?: string | null; extraIds?: string[]; deep?: boolean; direction?: string; audienceId?: string | null }): Promise<R> {
  if (!aiConfigured()) return { ok: false, error: "Writing posts isn't set up on this server." };
  const format: Format = input.format === "conversation" || input.format === "dialogue" ? input.format : "carousel";
  const pair = format !== "carousel";
  if (pair && (!input.partnerId || input.partnerId === input.characterId)) return { ok: false, error: "Choose a second character for the conversation." };
  // News carousels take two to four characters, all different.
  const extraIds = format === "dialogue" ? [...new Set((input.extraIds ?? []).filter(Boolean))].filter((id) => id !== input.characterId && id !== input.partnerId).slice(0, 2) : [];
  // The setup boundary: without a key on the server, nothing is sent anywhere.
  if (format === "dialogue" && !openaiConfigured()) return { ok: false, error: "OpenAI isn't connected yet. Add OPENAI_API_KEY to the server's environment variables (Vercel), then redeploy." };
  const sb = await supabaseServer();
  const { stories, outlets } = await loadWorldStories(sb, input.projectId);
  const manual = input.manual ? manualBundle(input.manual) : null;
  if (input.manual && !manual) return { ok: false, error: "Enter a headline and at least one outlet that reported it." };
  const picked = manual ? null : stories.find((s) => s.key === input.storyKey);
  if (!manual && !picked) return { ok: false, error: "That story isn't in the World anymore. Choose another." };
  // A typed-in story is matched against the World by its headline (for related coverage and each character's research).
  const story: Story = picked ?? { key: manual!.key, headline: manual!.headline, outlets: manual!.outlets, first: manual!.first, latest: manual!.latest,
    reports: [], reactions: [], standing: manual!.standing, corrected: false } as unknown as Story;
  const a = await loadWho(sb, input.projectId, input.characterId, story, stories);
  if (!a) return { ok: false, error: "Character not found." };
  const b = pair ? await loadWho(sb, input.projectId, input.partnerId!, story, stories) : null;
  if (pair && !b) return { ok: false, error: "The second character wasn't found." };
  const extras = [];
  for (const id of extraIds) {
    const w = await loadWho(sb, input.projectId, id, story, stories);
    if (!w) return { ok: false, error: "One of the characters wasn't found." };
    extras.push(w);
  }
  const related = a.context.related_world_stories;
  const notes = (input.notes ?? "").trim().slice(0, 1500);
  const bundle: StoryBundle = { ...(manual ?? bundleOf(picked!)), related, ...(notes ? { source_notes: notes } : {}) };
  const { data: runId, error } = await sb.rpc("post_request", { p_project: input.projectId, p_character: input.characterId, p_story: bundle,
    p_format: format, p_partner: b?.id ?? null, p_extra: extras.map((w) => w.id) });
  if (error) return fail(error);
  const known = [...new Set([...outlets, ...bundle.outlets])];
  // How the two are connected on the Connections desk.
  const castAll = b ? [a, b, ...extras] : [a];
  const between = [...new Set(castAll.flatMap((w) => w.context.connections.filter((c) => castAll.some((o) => o.id !== w.id && c.includes(o.name)))))].slice(0, 12);
  let audience: Audience | null = null;
  if (format === "dialogue" && input.audienceId) {
    const { data: au } = await sb.from("post_audiences").select("id, name, profile").eq("id", input.audienceId).eq("project_id", input.projectId).is("archived_at", null).maybeSingle();
    audience = (au as Audience | null) ?? null;
  }
  const r = format === "dialogue" && b ? await runDuet(String(runId), { cast: castAll, between, bundle, knownOutlets: known, direction: input.direction, audience })
    : b ? await runConversation(String(runId), { a, b, bundle, knownOutlets: known, between, deep: !!input.deep })
    : await runPost(String(runId), { name: a.name, description: a.description, profile: a.profile, bundle, knownOutlets: known, state: a.state, context: a.context });
  touch(input.projectId);
  return r.ok ? { ok: true, id: r.postId, note: "Draft ready. Read the checks, edit anything, then approve." } : { ok: false, error: r.error };
}

/** Save her edits; the checks are worked out again by Studio's code. */
export async function editPost(input: { projectId: string; postId: string; texts: string[]; version: number }): Promise<R> {
  const sb = await supabaseServer();
  const { data: post } = await sb.from("character_posts").select("story, slides, format, voice").eq("id", input.postId).eq("project_id", input.projectId).maybeSingle();
  if (!post) return { ok: false, error: "Post not found." };
  const { outlets } = await loadWorldStories(sb, input.projectId);
  const text = (i: number) => String(input.texts[i] ?? "").trim().slice(0, 2000);
  let slides: Slide[] | Turn[] | DuetSlide[];
  let checks;
  if (post.format === "dialogue") {
    // Slides, then the caption as the last text. The news slide is rebuilt by code, never edited.
    const old = post.slides as DuetSlide[];
    if (input.texts.length !== old.length + 1) return { ok: false, error: "The carousel changed. Reload and try again." };
    slides = old.map((t, i) => (t.role === "news" ? t : { ...t, text: text(i) }));   // a legacy news slide stays as built
    const typed = text(old.length).replace(FICTION_LABEL, "").trim();
    const story = post.story as StoryBundle;
    const caption = typed.includes("Source: ") ? `${typed}${typed.includes(FICTION_LABEL) ? "" : `\n\n${FICTION_LABEL}`}` : buildCaption(typed, story, DEFAULT_CTA);
    const v = (post.voice ?? {}) as { cast?: string[]; source_note?: string };
    checks = checkDuet(slides, caption, story, [...outlets, ...story.outlets], v.cast);
    const voice = { ...((post.voice ?? {}) as Record<string, unknown>), caption, alt_text: altText(slides, v.source_note) };
    const { error: ve } = await sb.rpc("post_set_caption", { p_project: input.projectId, p_post: input.postId, p_voice: voice });
    if (ve) return fail(ve);
  } else if (post.format === "conversation") {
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

/** Add (no id) or update an audience. */
export async function saveAudience(input: { projectId: string; id?: string | null; name: string; profile: string }): Promise<R> {
  const a = cleanAudience(input.name, input.profile);
  if (!a) return { ok: false, error: "Give the audience a name and a profile of at least a sentence." };
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("audience_save", { p_project: input.projectId, p_id: input.id ?? null, p_name: a.name, p_profile: a.profile });
  if (error) return fail(error);
  touch(input.projectId);
  return { ok: true, id: String(data), note: input.id ? "Audience saved." : "Audience added." };
}

export async function archiveAudience(input: { projectId: string; id: string }): Promise<R> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("audience_archive", { p_project: input.projectId, p_id: input.id });
  if (error) return fail(error);
  touch(input.projectId);
  return { ok: true, note: "Audience removed." };
}
