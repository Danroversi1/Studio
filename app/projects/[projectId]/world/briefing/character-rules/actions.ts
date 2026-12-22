"use server";

import { revalidatePath } from "next/cache";
import { friendlyError } from "@/lib/errors";
import { supabaseServer } from "@/lib/supabase/server";
import { checkContent, type RuleInput } from "@/lib/characters/rule-review";

export async function saveRuleReview(input: RuleInput) {
  if (!input || typeof input.approve !== "boolean" || !Number.isSafeInteger(input.revision)
      || input.revision < 0 || !Number.isSafeInteger(input.day) || !Number.isSafeInteger(input.profileVersion))
    return { error: "Reload the character before saving." };
  const problem = checkContent(input);
  if (problem) return { error: problem };
  const db = await supabaseServer();
  const { error } = await db.rpc("character_rules_save", {
    p_project: input.project, p_character: input.character, p_revision: input.revision,
    p_profile_version: input.profileVersion, p_day: input.day, p_rules: input.rules,
    p_knowledge: input.knowledge, p_moves: input.moves, p_approve: input.approve,
  });
  if (error) return { error: friendlyError(error).message };
  revalidatePath("/projects/" + input.project + "/world/briefing/character-rules");
  return { error: null };
}
