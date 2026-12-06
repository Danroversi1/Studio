"use server";
// "How {name} is doing" controls: starting point, overriding a day, and which of her paired
// computers judges, or Cloudflare's free cloud model. Only "Judge waiting days now" and switching
// to the cloud reach a model (Workers AI); scores are recomputed by Studio's code.
import { revalidatePath } from "next/cache";
import { friendlyError } from "@/lib/errors";
import { supabaseServer } from "@/lib/supabase/server";
import { settleCharacter } from "@/lib/mood/run";
import { cloudJudgeConfigured, judgeWaitingInCloud } from "@/lib/mood/cloud";

export type MR = { ok: true; note?: string } | { ok: false; error: string };
const fail = (e: { code?: string; message?: string } | null): MR => ({ ok: false, error: friendlyError(e).message });
const touch = (projectId: string, characterId: string) => revalidatePath(`/projects/${projectId}/items/${characterId}`);

export async function moodSetStart(input: { projectId: string; characterId: string; value: number }): Promise<MR> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("mood_set_start", { p_project: input.projectId, p_character: input.characterId, p_value: input.value });
  if (error) return fail(error);
  await settleCharacter(input.characterId);
  touch(input.projectId, input.characterId);
  return { ok: true, note: "Starting point saved. Scored days were worked out again from it." };
}

export async function moodOverride(input: { projectId: string; characterId: string; day: string; score: number | null; note: string }): Promise<MR> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("mood_override", { p_project: input.projectId, p_character: input.characterId, p_day: input.day, p_score: input.score, p_note: input.note });
  if (error) return fail(error);
  await settleCharacter(input.characterId);
  touch(input.projectId, input.characterId);
  return { ok: true, note: input.score === null ? "Back to the worked-out score." : "Saved. Later days build on your number." };
}

export async function moodSetJudge(input: { projectId: string; characterId: string; deviceId: string | null }): Promise<MR> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("mood_set_judge", { p_project: input.projectId, p_device: input.deviceId });
  if (error) return fail(error);
  touch(input.projectId, input.characterId);
  return { ok: true, note: input.deviceId ? "This computer judges the film's moods from now on." : "No computer judges moods now; days wait." };
}

/** Use Cloudflare's free Workers AI as the film's mood judge (and judge any waiting days now). */
export async function moodSetJudgeCloud(input: { projectId: string; characterId: string; on: boolean }): Promise<MR> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("mood_set_judge_cloud", { p_project: input.projectId, p_on: input.on });
  if (error) return fail(error);
  if (!input.on) { touch(input.projectId, input.characterId); return { ok: true, note: "The cloud no longer judges moods; days wait." }; }
  if (!cloudJudgeConfigured()) {
    touch(input.projectId, input.characterId);
    return { ok: true, note: "Cloudflare is chosen. Days are judged once CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_AI_TOKEN are added in Vercel." };
  }
  const r = await judgeWaitingInCloud(input.projectId, { budgetMs: 45_000 });
  touch(input.projectId, input.characterId);
  return r.error ? { ok: false, error: r.error } : { ok: true, note: `Cloudflare judges the film's moods each morning from now on.${r.judged ? ` ${r.judged} waiting day${r.judged === 1 ? "" : "s"} judged now.` : ""}` };
}

/** Judge the waiting days now instead of at the next morning run. */
export async function moodJudgeNow(input: { projectId: string; characterId: string }): Promise<MR> {
  const sb = await supabaseServer();
  const { data: set } = await sb.from("bubble_settings").select("judge_cloud").eq("project_id", input.projectId).maybeSingle();
  if (!set?.judge_cloud) return { ok: false, error: "Choose Cloudflare as the judge first." };
  // Re-confirming the setting checks she may change it (same permission as choosing the judge).
  const { error } = await sb.rpc("mood_set_judge_cloud", { p_project: input.projectId, p_on: true });
  if (error) return fail(error);
  const r = await judgeWaitingInCloud(input.projectId, { budgetMs: 45_000 });
  touch(input.projectId, input.characterId);
  if (r.error) return { ok: false, error: r.error };
  return { ok: true, note: r.judged ? `${r.judged} day${r.judged === 1 ? "" : "s"} judged.` : r.failed ? "Those days couldn't be judged; they'll be tried again." : "Nothing was waiting." };
}
