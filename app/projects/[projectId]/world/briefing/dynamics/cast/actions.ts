"use server";

import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";
import { validBatch } from "@/lib/characters/cast-review";
import { dynamicsError, type Beat } from "@/lib/characters/dynamics";

export async function approveQuiet(project: string, day: number, previews: Beat[], note: string) {
  if (!validBatch(day, previews, note))
    return { error: "Check your selection and enter a reason of 1 to 400 characters." } as const;
  const db = await supabaseServer();
  const { data, error } = await db.rpc("emotion_approve_quiet", {
    p_project: project,
    p_day: day,
    p_previews: previews,
    p_note: note.trim(),
  });
  if (error) {
    if (error.code === "P0001" || error.code === "42501") {
      const reason =
        error.message === "Invalid selection"
          ? "The selection is invalid. Reload to check the cast."
          : dynamicsError(error.message, error.code);
      return { error: "No changes saved. " + reason } as const;
    }
    return null;
  }
  if (data !== previews.length) return null;
  revalidatePath("/projects/" + project, "layout");
  return { count: previews.length } as const;
}
