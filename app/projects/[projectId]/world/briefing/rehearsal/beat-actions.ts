"use server";

import { revalidatePath } from "next/cache";
import type { BeatChange } from "@/lib/rehearsal/director-beats";
import { supabaseServer } from "@/lib/supabase/server";

// The client sends one change. The database owns the list, day and revision.
export async function changeBeat(project: string, day: number, version: number, change: BeatChange):
  Promise<{ version: number } | { error: string }> {
  const stale = { error: "This rehearsal changed. Reload before editing the saved events." };
  if (typeof project !== "string" || !Number.isSafeInteger(day) || day < 1 ||
      !Number.isSafeInteger(version) || version < 0 || !change || typeof change !== "object" ||
      ("add" in change) === ("remove" in change)) return stale;
  try {
    const db = await supabaseServer();
    // The RPC checks the tracked cast and fading under the clock lock.
    // Removing a withdrawn concern never needs to load the full rehearsal.
    const result = await db.rpc("rehearsal_change_beat", {
      p_project: project, p_start_day: day, p_version: version,
      p_add: "add" in change ? change.add : null,
      p_remove: "remove" in change ? change.remove : null,
    });
    if (result.error?.code === "42501") return { error: "Only a director can change rehearsal events." };
    if (result.error?.code === "PT409" || result.error?.code === "22023") return { error: result.error.message };
    if (result.error || result.data !== version + 1) throw Error("Unconfirmed save");
    revalidatePath(`/projects/${project}/world/briefing/rehearsal`);
    return { version: result.data };
  } catch {
    return { error: "Studio couldn’t confirm the save. Reload to check the saved events before retrying." };
  }
}
