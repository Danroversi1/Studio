// Catching up on posts that reached Instagram although Studio recorded the attempt as failed
// or unsure (Instagram can refuse the publish request, e.g. "action is blocked", and publish
// the post anyway). SERVER ONLY. Reads the account's recent posts and matches them to those
// attempts by caption; a match is recorded as posted. Posts nothing.
import { supabaseService } from "../supabase/server";
import { igConfigured, sameCaption } from "./publish";
import { igRecentMedia } from "./media";
import { matchPosted, type PendingPublish } from "./match";

/** Look for failed or unsure attempts of the last two weeks that are on Instagram after all. Never throws. */
export async function reconcileInstagram(projectId: string): Promise<number> {
  try {
    if (!igConfigured()) return 0;
    const svc = supabaseService();
    const since = new Date(Date.now() - 14 * 86_400_000).toISOString();
    const { data } = await svc.from("ticker_publishes").select("id, post_id, caption, created_at, status, account_id")
      .eq("project_id", projectId).gte("created_at", since).order("created_at", { ascending: false }).limit(100);
    const rows = (data ?? []) as (PendingPublish & { status: string; account_id: string })[];
    const done = new Set(rows.filter((r) => r.status === "posted" || r.status === "publishing" || r.status === "uploading").map((r) => r.post_id));
    const pending = rows.filter((r) => (r.status === "failed" || r.status === "unsure") && !done.has(r.post_id));
    if (!pending.length) return 0;
    let n = 0;
    for (const account of new Set(pending.map((p) => p.account_id))) {
      const media = await igRecentMedia(account, { limit: 30 });
      for (const m of matchPosted(pending.filter((p) => p.account_id === account), media)) {
        const { error } = await svc.rpc("ticker_publish_reconcile", { p_publish: m.publishId, p_media: m.mediaId, p_permalink: m.permalink, p_posted_at: m.postedAt });
        if (!error) n++;
      }
    }
    return n;
  } catch {
    return 0;
  }
}
