"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";
import {
  dynamicsError,
  type Beat,
  type Choice,
  type Review,
  type Temperament,
} from "@/lib/characters/dynamics";

export async function reviewBeat(
  project: string,
  character: string,
  day: number,
  choice: Choice | { mode: "withdraw"; id: string },
  expected: Beat | null,
  note: string,
): Promise<Review | { withdrawn: true } | { error: string } | null> {
  const db = await supabaseServer();
  const { data, error } = await db.rpc("emotion_review", {
    p_project: project,
    p_character: character,
    p_day: day,
    p_choice: choice,
    p_expected: expected,
    p_note: note,
  });
  if (error) return { error: dynamicsError(error.message, error.code) };
  if (!data) return null;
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
  if (error) return { ok: false, error: dynamicsError(error.message, error.code) } as const;
  if (data !== profile.version + 1) return null;
  revalidatePath("/projects/" + project, "layout");
  return { ok: true } as const;
}
