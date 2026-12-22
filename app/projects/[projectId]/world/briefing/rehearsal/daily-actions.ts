"use server";

import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";
import { prepareDaily } from "@/lib/rehearsal/daily-worker";
import { dailySetupIssue, setupWarning } from "@/lib/rehearsal/daily-setup";

type Command = "enable" | "disable" | "reset" | "prepare";

// The browser supplies no generation, day, saved memories or worker arguments.
export async function updateDaily(project: string, version: number, command: Command):
  Promise<{ notice: string } | { error: string }> {
  const stale = { error: "The schedule changed. Refresh before trying again." };
  if (typeof project !== "string" || !Number.isSafeInteger(version) || version < 0 ||
      !["enable", "disable", "reset", "prepare"].includes(command)) return stale;
  try {
    const db = await supabaseServer();
    const caps = await db.rpc("my_project_capabilities", { p_project: project });
    if (caps.error || !caps.data?.member || !caps.data.can_review || !caps.data.can_approve_canonical)
      return { error: "Director access is required to change daily rehearsals." };
    const schedule = await db.from("rehearsal_schedules").select("enabled,version,generation")
      .eq("project_id", project).maybeSingle();
    if (schedule.error || (schedule.data?.version ?? 0) !== version) return stale;
    const enabled = schedule.data?.enabled === true;
    const path = `/projects/${project}/world/briefing/rehearsal`;
    // Recheck on submit, including after a redeploy with a stale tab.
    if (command === "enable" || command === "prepare") {
      const error = setupWarning(dailySetupIssue(process.env), command);
      if (error) return { error };
    }
    if (command === "prepare") {
      const generation = schedule.data?.generation;
      if (!enabled || !generation) return stale;
      // The claim checks the generation, pause state and UTC date again under lock.
      const status = await prepareDaily(project, generation);
      revalidatePath(path);
      if (status === "failed") return { error: "Preparation failed. Check the latest run before retrying." };
      return { notice: status === "complete" ? "Today’s rehearsal is ready." : "No new run started. Check the current status." };
    }
    if ((command === "reset" && !schedule.data) || (command === "enable" && enabled) ||
        (command === "disable" && !enabled)) return stale;
    const saved = await db.rpc("rehearsal_schedule_save", {
      p_project: project, p_version: version, p_enabled: command === "reset" ? enabled : command === "enable",
      p_reset: command === "reset",
    });
    if (saved.error?.code === "PT409") return stale;
    if (saved.error || saved.data !== version + 1) throw Error("Unconfirmed change");
    revalidatePath(path);
    return { notice: command === "reset" ? "The next run will start fresh. Earlier runs stay in history."
      : command === "enable" ? "Daily rehearsals are on." : "Daily rehearsals are off. Saved lessons are preserved." };
  } catch {
    return { error: "Couldn’t confirm this change. Refresh to check the latest status." };
  }
}
