// The Ticker's grid workshop: every post as its own frame on an open canvas, and the profile
// as Instagram would show it, with the posts still in Studio planned in above what is live.
// Instagram's own posts are read from the linked account (the same token that posts); nothing
// is posted, scheduled or saved from here. No AI.
import { notFound } from "next/navigation";
import { getProjectShell } from "@/lib/data";
import { getTickerDesk } from "@/lib/ticker/data";
import { supabaseServer } from "@/lib/supabase/server";
import { igConfigured, IgError } from "@/lib/instagram/publish";
import { igRecentMedia, type IgMedia } from "@/lib/instagram/media";
import { GridCanvas } from "@/components/ticker/grid-canvas";

export const maxDuration = 60;

async function liveMedia(projectId: string): Promise<{ media: IgMedia[] | null; note: string | null }> {
  const sb = await supabaseServer();
  const { data } = await sb.from("ticker_settings").select("instagram").eq("project_id", projectId).maybeSingle();
  const ig = data?.instagram as { account_id?: unknown } | null | undefined;
  if (typeof ig?.account_id !== "string") return { media: null, note: "No Instagram account is linked to this film, so the grid shows only what was posted from Studio." };
  if (!igConfigured()) return { media: null, note: "This server has no Instagram access token, so the grid shows only what was posted from Studio." };
  try {
    return { media: await igRecentMedia(ig.account_id, { limit: 36 }), note: null };
  } catch (e) {
    const why = e instanceof IgError ? e.message : "Instagram couldn't be reached.";
    return { media: null, note: `Instagram's own posts couldn't be read (${why}). Showing what was posted from Studio instead.` };
  }
}

export default async function TickerGridPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const shell = await getProjectShell(projectId);
  if (!shell || !shell.caps.member || !shell.caps.can_review) notFound();
  const [desk, live, pubs] = await Promise.all([
    getTickerDesk(projectId),
    liveMedia(projectId),
    // The Instagram id of each post Studio put up, to match it with Instagram's own copy.
    supabaseServer().then((sb) => sb.from("ticker_publishes").select("post_id, media_id").eq("project_id", projectId).eq("status", "posted")),
  ]);
  const mediaIds = new Map(((pubs.data ?? []) as { post_id: string; media_id: string | null }[]).map((p) => [p.post_id, p.media_id]));
  const published = Object.fromEntries(Object.entries(desk.published).map(([id, p]) => [id, { ...p, media_id: mediaIds.get(id) ?? null }]));
  const titles = Object.fromEntries(desk.board.map((b) => [b.id, b.label]));
  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col gap-1">
        <p className="eyebrow">{shell.project.name} · Ticker</p>
        <h1 className="display text-4xl leading-none">Grid workshop</h1>
        <p className="max-w-3xl text-sm text-muted">
          Every post as its own frame, and the profile as a visitor would see it. Posts still in Studio sit above what is live, in the
          order you set; the order and where frames sit are kept in this browser. Nothing is posted from here.
        </p>
      </header>
      <GridCanvas projectId={projectId} theme={desk.theme} posts={desk.posts} published={published} titles={titles}
        username={desk.instagram?.username || null} media={live.media} mediaNote={live.note} />
    </div>
  );
}
