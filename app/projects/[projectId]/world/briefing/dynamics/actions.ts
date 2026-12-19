"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";
import type { Beat, Choice, Review } from "@/lib/characters/dynamics";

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
