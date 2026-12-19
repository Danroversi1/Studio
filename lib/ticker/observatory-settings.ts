import { supabaseServer } from "../supabase/server";
import { themes, type SavedTopic } from "./observatory";

// One snapshot for the settings and child rows. Missing migration fails closed.
export async function observatorySettings(project: string) {
  const db = await supabaseServer();
  const { data, error } = await db
    .from("observatory_settings")
    .select("themes,version,observatory_topics(series_id,question,deadline,topic)")
    .eq("project_id", project)
    .maybeSingle();
  if (error) return null;
  return {
    version: Number(data?.version ?? 0),
    enabled: themes.filter((t) => data?.themes?.includes(t)),
    saved: (data?.observatory_topics ?? []) as SavedTopic[],
  };
}
