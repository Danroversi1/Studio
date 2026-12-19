"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";
import type { Beat, Choice, Review, Temperament } from "@/lib/characters/dynamics";

export async function reviewBeat(
  project: string,
  character: string,
  day: number,
  choice: Choice | { mode: "withdraw"; id: string },
  expected: Beat | null,
  note: string,
): Promise<Review | { withdrawn: true } | null> {
  const db = await supabaseServer();
  const { data, error } = await db.rpc("emotion_review", {
    p_project: project,
    p_character: character,
    p_day: day,
    p_choice: choice,
    p_expected: expected,
    p_note: note,
  });
  if (error || !data) return null;
  if (expected || data.withdrawn) revalidatePath("/projects/" + project, "layout");
  return data;
}

export async function saveTemperament(project: string, character: string, day: number, profile: Temperament) {
  const db = await supabaseServer();
  const { data, error } = await db.rpc("temperament_save", {
    p_project: project,
    p_character: character,
    p_day: day,
    p_version: profile.version,
    p_stress: profile.stress,
    p_happiness: profile.happiness,
    p_recovery: profile.recovery,
    p_threshold: profile.threshold,
    p_rationale: profile.rationale,
  });
  if (error || data !== profile.version + 1) return false;
  revalidatePath("/projects/" + project, "layout");
  return true;
}
