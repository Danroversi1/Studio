// SERVER. The Ticker feeds the World: when a post is sent to be written, the World starts
// following the number's subject (the same free news and reactions feeds a person can follow
// by hand) and reads them straight away, so the reports are in the World before the writer
// looks. The topic then stays in the World and is checked once a day like any other. No model.
import type { supabaseServer } from "../supabase/server";
import { refreshFeed } from "../knowledge/refresh";
import { buildWatchFeeds } from "../knowledge/watch";
import type { Subject } from "./context";

type Db = Awaited<ReturnType<typeof supabaseServer>>;
export interface WorldFed { topic: string; /** The World began following it for this post. */ started: boolean; /** New reports the read brought in. */ added: number; note?: string }

/** The World topic for a number: its subject as a person would type it ("Riemann Hypothesis", "Bitcoin"). "" = nothing to follow. */
export const worldTopic = (subject: Subject) => subject.query.replace(/"/g, "").replace(/\s+/g, " ").trim().slice(0, 120);

/** Make the World follow this number's subject (if it doesn't yet) and read it now. Never throws: a draft is written either way. */
export async function feedWorld(sb: Db, projectId: string, subject: Subject): Promise<WorldFed | null> {
  const topic = worldTopic(subject);
  if (topic.length < 2) return null;
  try {
    const rows = async () => ((await sb.from("knowledge_sources").select("id, last_success_at").eq("project_id", projectId).ilike("watch_query", topic.replace(/[%_\\]/g, "\\$&"))
      .is("watch_character", null).is("archived_at", null)).data ?? []) as { id: string; last_success_at: string | null }[];
    let feeds = await rows(), started = false, note: string | undefined;
    if (!feeds.length) {
      const { error } = await sb.rpc("kb_world_watch_add", { p_project: projectId, p_query: topic, p_feeds: buildWatchFeeds(topic, { news: true, reactions: true }) });
      if (error) note = /up to 30 topics/i.test(error.message) ? "The World is following 30 topics already, so it couldn't add this one. Stop one on the World page." : error.message.slice(0, 200);
      else started = true;
      feeds = await rows();
    }
    // Read now unless it was read within the last half hour (a second draft about the same subject).
    const due = feeds.filter((f) => !f.last_success_at || Date.now() - Date.parse(f.last_success_at) > 30 * 60_000);
    const outs = await Promise.all(due.map((f) => refreshFeed(f.id, true).catch(() => ({ ok: false as const, added: 0 }))));
    return { topic, started, added: outs.reduce((n, o) => n + (o.ok ? (o as { added?: number }).added ?? 0 : 0), 0), note };
  } catch { return { topic, started: false, added: 0, note: "The World couldn't be read just now." }; }
}
