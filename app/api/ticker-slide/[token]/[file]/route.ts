// One slide of a ticker post that is being sent to Instagram, as a JPEG. Instagram's servers
// fetch the images themselves, so this address is public, but only for the few minutes a
// publish is under way, and only to someone holding the publish's long random token (which
// Studio gives to Instagram and no one else). The images are deleted when the publish ends.
import { NextResponse } from "next/server";
import { supabaseService } from "@/lib/supabase/server";

export const maxDuration = 15;
const WINDOW_MS = 15 * 60_000;

export async function GET(_req: Request, { params }: { params: Promise<{ token: string; file: string }> }) {
  const { token, file } = await params;
  const no = () => new NextResponse("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  const m = /^([1-4])\.jpg$/.exec(file);
  if (!m || !/^[0-9a-f]{64}$/.test(token)) return no();
  const sb = supabaseService();
  const { data: pub } = await sb.from("ticker_publishes").select("id, status, updated_at").eq("token", token).maybeSingle();
  if (!pub || pub.status !== "publishing" || Date.now() - Date.parse(pub.updated_at) > WINDOW_MS) return no();
  const { data: img } = await sb.from("ticker_publish_images").select("bytes").eq("publish_id", pub.id).eq("idx", Number(m[1]) - 1).maybeSingle();
  const hex = typeof img?.bytes === "string" && img.bytes.startsWith("\\x") ? img.bytes.slice(2) : "";
  if (!hex) return no();
  const bytes = Buffer.from(hex, "hex");
  return new NextResponse(new Uint8Array(bytes), {
    headers: { "Content-Type": "image/jpeg", "Content-Length": String(bytes.length), "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "X-Robots-Tag": "noindex" },
  });
}
