// Artwork download. RLS decides whether the caller may see the asset row at all; only then
// is a short-lived signed URL issued. Unauthorized and nonexistent look identical (404).
import { NextResponse } from "next/server";
import { assertConfiguredBucket, getStorage } from "@/lib/storage";
import { supabaseServer } from "@/lib/supabase/server";

const DOWNLOAD_TTL_SECONDS = 5 * 60;

export async function GET(request: Request, { params }: { params: Promise<{ assetId: string }> }) {
  const { assetId } = await params;
  const sb = await supabaseServer();
  const { data: asset } = await sb.from("assets").select("storage_bucket, storage_key, mime_type").eq("id", assetId).maybeSingle();
  if (!asset) return new NextResponse("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

  assertConfiguredBucket(asset.storage_bucket);
  const signed = await (await getStorage()).signDownload(asset.storage_key, DOWNLOAD_TTL_SECONDS);
  // Retry failed anonymous canvas reads through this origin. Never proxy arbitrary
  // URLs or documents. The normal path still redirects directly to private storage.
  if (new URL(request.url).searchParams.get("canvas") === "1") {
    const type = asset.mime_type;
    if (type !== "image/png" && type !== "image/jpeg") return new NextResponse(null, { status: 415 });
    const image = await fetch(signed.url, { cache: "no-store", redirect: "error" }).catch(() => null);
    if (!image?.ok || !image.body) return new NextResponse(null, { status: 502 });
    return new NextResponse(image.body, { headers: {
      "Content-Type": type, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "same-origin",
    } });
  }
  const res = NextResponse.redirect(signed.url, 302);
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}
