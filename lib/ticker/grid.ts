// The grid workshop's order of posts, as Instagram would show them on the profile: newest at
// the top left. What is already on the account comes from Instagram itself; the posts still
// in Studio go above it in the order she plans them. Pure (no model, no network); unit-tested.
import type { IgMedia } from "../instagram/media";

export interface GridPostIn { id: string; status: "draft" | "approved" | "rejected"; created_at: string }
export interface GridPublishIn { status: string; media_id?: string | null; permalink: string | null; posted_at: string | null }

export type GridItem =
  /** A post on Instagram, as Instagram returned it; `postId` when it was posted from Studio. */
  | { key: string; source: "instagram"; media: IgMedia; postId: string | null }
  /** A Studio post. `live`: it was posted, but Instagram's own copy couldn't be read. */
  | { key: string; source: "studio"; postId: string; live: boolean };

/**
 * The planned order: posts already placed keep their place; posts not placed yet go first
 * (they are the newest work), in the default order given.
 */
export function orderPlan(ids: string[], saved: string[]): string[] {
  const have = new Set(ids);
  const kept = saved.filter((id, i) => have.has(id) && saved.indexOf(id) === i);
  const placed = new Set(kept);
  return [...ids.filter((id) => !placed.has(id)), ...kept];
}

/** Move one id within a plan to a new index (clamped). */
export function movePlan(plan: string[], id: string, to: number): string[] {
  const from = plan.indexOf(id);
  if (from < 0) return plan;
  const next = plan.filter((x) => x !== id);
  next.splice(Math.max(0, Math.min(next.length, to)), 0, id);
  return next;
}

const time = (s: string | null | undefined) => { const t = Date.parse(s ?? ""); return Number.isFinite(t) ? t : 0; };
const stripQuery = (u: string | null | undefined) => (u ?? "").split("?")[0].replace(/\/+$/, "");

export function gridItems(input: {
  posts: GridPostIn[]; published: Record<string, GridPublishIn>;
  /** Instagram's own list, newest first; null when it couldn't be read (or no account is linked). */
  media: IgMedia[] | null;
  /** The saved planned order (post ids). */
  plan: string[]; showSetAside: boolean;
}): { planned: GridItem[]; live: GridItem[]; plan: string[] } {
  const { posts, published, media } = input;
  const posted = (id: string) => published[id]?.status === "posted";

  let live: GridItem[];
  const matched = new Set<string>();
  if (media) {
    const byMedia = new Map<string, string>(), byLink = new Map<string, string>();
    for (const [postId, p] of Object.entries(published)) {
      if (p.status !== "posted") continue;
      if (p.media_id) byMedia.set(p.media_id, postId);
      if (p.permalink) byLink.set(stripQuery(p.permalink), postId);
    }
    live = media.map((m) => {
      const postId = byMedia.get(m.id) ?? (m.permalink ? byLink.get(stripQuery(m.permalink)) : undefined) ?? null;
      if (postId) matched.add(postId);
      return { key: `ig:${m.id}`, source: "instagram" as const, media: m, postId };
    });
  } else {
    live = posts.filter((p) => posted(p.id))
      .sort((a, b) => time(published[b.id]?.posted_at ?? b.created_at) - time(published[a.id]?.posted_at ?? a.created_at))
      .map((p) => ({ key: `post:${p.id}`, source: "studio" as const, postId: p.id, live: true }));
  }

  // Waiting in Studio: approved first, then drafts, newest first within each.
  const rank = (p: GridPostIn) => (p.status === "approved" ? 0 : p.status === "draft" ? 1 : 2);
  const waiting = posts.filter((p) => !posted(p.id) && !matched.has(p.id) && (input.showSetAside || p.status !== "rejected"))
    .sort((a, b) => rank(a) - rank(b) || time(b.created_at) - time(a.created_at));
  const plan = orderPlan(waiting.map((p) => p.id), input.plan);
  return { planned: plan.map((id) => ({ key: `post:${id}`, source: "studio" as const, postId: id, live: false })), live, plan };
}
