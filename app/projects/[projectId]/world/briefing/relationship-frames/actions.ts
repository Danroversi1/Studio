"use server";

import { revalidatePath } from "next/cache";
import { friendlyError } from "@/lib/errors";
import { supabaseServer } from "@/lib/supabase/server";
import { checkFrame, type FrameInput } from "@/lib/characters/frame-review";

export async function saveFrame(input: FrameInput) {
  const problem = checkFrame(input);
  if (problem) return { error: problem };
  // The RPC checks director access, both rule revisions, the active concern
  // and the saved draft under lock, using the signed-in director's session.
  const db = await supabaseServer();
  const { error } = await db.rpc("relationship_frame_save", {
    p_project: input.project_id, p_kind: input.kind, p_revision: input.revision,
    p_hub: input.hub_id, p_other: input.other_id, p_concern: input.concern_id,
    p_hub_revision: input.hub_revision, p_other_revision: input.other_revision,
    p_facts: input.facts, p_policy: input.policy, p_approve: input.approve,
  });
  if (error) return { error: friendlyError(error).message };
  revalidatePath("/projects/" + input.project_id + "/world/briefing/relationship-frames");
  return { error: null };
}
