import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { checkedSnapshot, directorView, endOfDay } from "@/lib/rehearsal/story-records";
import type { StoryView } from "@/lib/rehearsal/story-view";

// An optional director read. Missing migration, stale clock or RLS denial
// cannot turn a private run into canon or prevent reading its saved history.
export async function loadCanonStory(project:string):Promise<StoryView|null> {
  try {
    const db = await supabaseServer();
    const clock = await db.from("sim_settings").select("clock_day").eq("project_id",project).maybeSingle();
    const day = clock.data?.clock_day;
    if(clock.error || !Number.isSafeInteger(day) || day<0) return null;
    const {data,error} = await db.rpc("story_time_as_of",{p_project:project,p_branch:"canon",p_day:day,
      p_beat:endOfDay}).abortSignal(AbortSignal.timeout(2500)).retry(false);
    if(error) return null;
    return directorView(checkedSnapshot(data,{project,branch:"canon",day,beat:endOfDay,reader:null}));
  } catch { return null; }
}
