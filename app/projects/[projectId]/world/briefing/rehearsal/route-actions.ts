"use server";

import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";

// Only the next generation's preference is editable. The database checks
// director permission and both versions and determines the current generation.
export async function saveRouteSetting(project: string, version: number, scheduleVersion: number, enabled: boolean):
  Promise<{ notice: string } | { error: string }> {
  const stale = { error: "The schedule or route learning setting changed. Refresh before saving." };
  if (typeof project !== "string" || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(project) ||
      !Number.isSafeInteger(version) || version < 0 || !Number.isSafeInteger(scheduleVersion) ||
      scheduleVersion < 0 || typeof enabled !== "boolean") return stale;
  try {
    const db = await supabaseServer();
    const saved = await db.rpc("rehearsal_route_save", {
      p_project: project, p_version: version, p_schedule_version: scheduleVersion, p_enabled: enabled,
    });
    if (saved.error?.code === "PT409") return stale;
    if (saved.error?.code === "42501") return { error: "Director access is required to change route learning." };
    if (saved.error || saved.data !== version + 1) throw Error("Unconfirmed route preference");
    revalidatePath(`/projects/${project}/world/briefing/rehearsal`);
    return { notice: `Route learning will be ${enabled ? "on" : "off"} for the next fresh rehearsal.` };
  } catch {
    return { error: "Couldn’t confirm the setting. Refresh to check route learning." };
  }
}
