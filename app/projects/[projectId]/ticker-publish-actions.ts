"use server";
// Posting an approved ticker post to Instagram. Nothing here runs on a schedule or on
// approval alone: a person presses "Approve and post" (or "Post to Instagram") and confirms.
// The browser draws the four slides and sends them; the server hands Instagram their
// short-lived addresses, publishes the carousel with the post's caption, and records the
// result. A post can go to Instagram once. No AI.
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { friendlyError } from "@/lib/errors";
import { supabaseServer, supabaseService } from "@/lib/supabase/server";
import { igAccount, igConfigured, IgError, igPublishCarousel } from "@/lib/instagram/publish";
import { TICKER_ROLES, type TickerSlide } from "@/lib/ticker/reading";

type R = { ok: true; id?: string; note?: string } | { ok: false; error: string };
const fail = (e: { code?: string; message?: string } | null): R => ({ ok: false, error: friendlyError(e).message });
const touch = (projectId: string) => revalidatePath(`/projects/${projectId}/ticker`);
const NO_TOKEN = "This server has no Instagram access token yet. Add INSTAGRAM_ACCESS_TOKEN in Vercel, then redeploy.";

/**
 * The site address Instagram can fetch the images from. Not every address of this site is
 * open to the outside (Vercel puts a sign-in wall on some), so each candidate is tried from
 * here first and the first one that really serves the slide as a JPEG is used.
 */
async function openSite(token: string): Promise<string | null> {
  const h = await headers();
  const host = (h.get("x-forwarded-host") ?? h.get("host") ?? "").split(",")[0].trim();
  const clean = (v: string | undefined | null) => {
    const t = (v ?? "").trim().replace(/\/+$/, "");
    if (!t) return "";
    const url = /^https?:\/\//.test(t) ? t : `https://${t}`;
    return /^https:\/\/(?!localhost|127\.|\[)[a-z0-9.-]+$/i.test(url) ? url : "";
  };
  const candidates = [...new Set([clean(process.env.INSTAGRAM_IMAGE_BASE_URL), clean(process.env.VERCEL_PROJECT_PRODUCTION_URL), clean(process.env.APP_URL), clean(host)].filter(Boolean))];
  for (const site of candidates) {
    try {
      const res = await fetch(`${site}/api/ticker-slide/${token}/1.jpg`, { cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(8000) });
      const head = new Uint8Array(await res.arrayBuffer()).subarray(0, 3);
      if (res.status === 200 && (res.headers.get("content-type") ?? "").startsWith("image/jpeg") && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return site;
    } catch { /* try the next address */ }
  }
  return null;
}

async function linkedAccount(projectId: string): Promise<{ accountId: string; username: string } | null> {
  const sb = await supabaseServer();
  const { data } = await sb.from("ticker_settings").select("instagram").eq("project_id", projectId).maybeSingle();
  const ig = data?.instagram as { account_id?: unknown; username?: unknown } | null | undefined;
  return typeof ig?.account_id === "string" ? { accountId: ig.account_id, username: typeof ig.username === "string" ? ig.username : "" } : null;
}

/** Ask Instagram whether the token reaches the film's account. Posts nothing. */
export async function checkInstagram(input: { projectId: string }): Promise<R> {
  const acct = await linkedAccount(input.projectId);
  if (!acct) return { ok: false, error: "This film has no Instagram account linked." };
  if (!igConfigured()) return { ok: false, error: NO_TOKEN };
  try {
    const a = await igAccount(acct.accountId);
    return { ok: true, note: `Connected to @${a.username || acct.username}. Studio can post there when you press “Approve and post”.` };
  } catch (e) {
    return { ok: false, error: e instanceof IgError ? e.message : "Instagram couldn't be reached. Try again." };
  }
}

export async function beginInstagramPost(input: { projectId: string; postId: string; force?: boolean }): Promise<R> {
  if (!igConfigured()) return { ok: false, error: NO_TOKEN };
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("ticker_publish_begin", { p_project: input.projectId, p_post: input.postId, p_force: !!input.force });
  if (error) return fail(error);
  return { ok: true, id: data as string };
}

export async function uploadInstagramSlide(input: { projectId: string; publishId: string; index: number; jpeg: string }): Promise<R> {
  if (typeof input.jpeg !== "string" || input.jpeg.length > 4_100_000 || !/^[A-Za-z0-9+/]+=*$/.test(input.jpeg)) return { ok: false, error: "That slide image couldn't be read." };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("ticker_publish_image", { p_project: input.projectId, p_publish: input.publishId, p_idx: input.index, p_jpeg: input.jpeg });
  return error ? fail(error) : { ok: true };
}

export async function publishInstagramPost(input: { projectId: string; publishId: string }): Promise<R> {
  if (!igConfigured()) return { ok: false, error: NO_TOKEN };
  const sb = await supabaseServer();
  // The person's own rights and the post's state are checked here, by the database.
  const { error } = await sb.rpc("ticker_publish_start", { p_project: input.projectId, p_publish: input.publishId });
  if (error) return fail(error);
  const svc = supabaseService();
  const finish = (status: "posted" | "failed" | "unsure", media: string | null, permalink: string | null, err: string | null) =>
    svc.rpc("ticker_publish_finish", { p_publish: input.publishId, p_status: status, p_media: media, p_permalink: permalink, p_error: err });
  try {
    const { data: pub } = await svc.from("ticker_publishes").select("token, account_id, caption, post_id").eq("id", input.publishId).eq("project_id", input.projectId).maybeSingle();
    if (!pub) throw new IgError("Post not found.");
    const { data: post } = await svc.from("ticker_posts").select("slides").eq("id", pub.post_id).maybeSingle();
    const slides = (post?.slides ?? []) as TickerSlide[];
    const site = await openSite(pub.token);
    if (!site) throw new IgError("Instagram couldn't be given the slide images: none of this site's addresses is open to the outside. Nothing was posted.");
    const account = await igAccount(pub.account_id);
    const images = TICKER_ROLES.map((role, i) => ({ url: `${site}/api/ticker-slide/${pub.token}/${i + 1}.jpg`, alt: slides.find((s) => s.role === role)?.text ?? "" }));
    const out = await igPublishCarousel({ accountId: pub.account_id, host: account.host, images, caption: pub.caption });
    await finish("posted", out.mediaId || null, out.permalink, null);
    touch(input.projectId);
    return { ok: true, note: `Posted to @${account.username || "Instagram"}.${out.permalink ? "" : " Open the account to see it."}` };
  } catch (e) {
    const unsure = e instanceof IgError && e.unsure;
    const message = e instanceof IgError ? e.message : "Instagram couldn't be reached. Nothing was posted; try again.";
    await finish(unsure ? "unsure" : "failed", null, null, message);
    touch(input.projectId);
    return { ok: false, error: message };
  }
}
