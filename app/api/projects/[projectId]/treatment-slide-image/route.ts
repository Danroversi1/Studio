// One slide of the film's treatment as a picture, so the browser can read its colors (the
// Ticker's look). Only for a Slides deck linked to this film. Two ways in:
//   * a deck shared "anyone with the link can view": Google's own PNG export of that slide;
//   * a private deck: `src` is the short-lived picture address Google gave her browser
//     (Slides API thumbnail), fetched here because a page can't read another site's pixels.
// Nothing is stored. No AI.
import { NextResponse } from "next/server";
import { googleContentHost, slideImageSource } from "@/lib/google/links";
import { supabaseServer } from "@/lib/supabase/server";

export const maxDuration = 30;
const MAX_BYTES = 12 * 1024 * 1024;

export async function GET(req: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const q = new URL(req.url).searchParams;
  const file = q.get("file") ?? "";
  const no = (status: number, error: string) => NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
  const target = slideImageSource(file, q.get("slide") ?? "", q.get("src"));
  if (!target) return no(400, "Unknown slide.");
  const sb = await supabaseServer();
  // RLS: only someone on this film sees its references.
  const { data: refs } = await sb.from("research_references").select("id").eq("project_id", projectId)
    .like("source_url", `%/presentation/d/${file}%`).limit(1);
  if (!refs?.length) return no(404, "That treatment isn't linked to this film.");
  try {
    const res = await fetch(target, { cache: "no-store", redirect: "follow", signal: AbortSignal.timeout(20000) });
    const host = new URL(res.url).hostname;
    const type = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (!res.ok || !(host === "docs.google.com" || googleContentHost(host)) || !/^image\/(png|jpeg)$/.test(type)) {
      return no(502, "Google didn't share that slide's picture (is the treatment shared \"anyone with the link\"?).");
    }
    const bytes = await res.arrayBuffer();
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_BYTES) return no(502, "That slide's picture couldn't be read.");
    return new NextResponse(bytes, { headers: { "Content-Type": type, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch {
    return no(502, "Google couldn't be reached. Try again.");
  }
}
