// Matching Studio's failed or unsure Instagram attempts to posts that are on the account. Pure.
import type { IgMedia } from "./media";
import { sameCaption } from "./publish";

export interface PendingPublish { id: string; post_id: string; caption: string; created_at: string }
export interface Found { publishId: string; mediaId: string; permalink: string | null; postedAt: string | null }

/**
 * Pure; unit-tested. For each ticker post, the newest Instagram post whose caption is the
 * attempt's caption and that went up no earlier than a few minutes before the first attempt.
 * Each Instagram post is used once; the match is recorded on that post's latest attempt.
 */
export function matchPosted(pending: PendingPublish[], media: IgMedia[]): Found[] {
  const byPost = new Map<string, PendingPublish[]>();
  for (const p of pending) byPost.set(p.post_id, [...(byPost.get(p.post_id) ?? []), p]);
  const used = new Set<string>();
  const out: Found[] = [];
  for (const tries of byPost.values()) {
    tries.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
    const latest = tries[0], earliest = Date.parse(tries[tries.length - 1].created_at) - 5 * 60_000;
    if (!latest.caption.trim()) continue;
    const hit = media.find((m) => !used.has(m.id) && sameCaption(m.caption, latest.caption) && (!m.timestamp || Date.parse(m.timestamp) >= earliest));
    if (!hit) continue;
    used.add(hit.id);
    out.push({ publishId: latest.id, mediaId: hit.id, permalink: hit.permalink, postedAt: hit.timestamp });
  }
  return out;
}
