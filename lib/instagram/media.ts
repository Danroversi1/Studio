// Reading what is already on the film's Instagram account, for the grid workshop. SERVER ONLY.
// One read of the account's recent posts through the same Graph API and token that posting
// uses (lib/instagram/publish.ts). Posts nothing, stores nothing: the image addresses Meta
// returns are short-lived and are only handed to the browser to show.
import { igAccount, igCall, IgError, igToken } from "./publish";

type Fetch = typeof fetch;

/** One post as it stands on Instagram. `images` are its slides in order (a cover for a video). */
export interface IgMedia {
  id: string; kind: "image" | "carousel" | "video"; caption: string; permalink: string | null; timestamp: string | null; images: string[];
}

const FIELDS = "id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,children{id,media_type,media_url,thumbnail_url}";

const https = (v: unknown): string | null => (typeof v === "string" && v.startsWith("https://") ? v : null);
function picture(m: Record<string, unknown>): string | null {
  return m.media_type === "VIDEO" ? https(m.thumbnail_url) ?? null : https(m.media_url) ?? https(m.thumbnail_url);
}

/** Turn the Graph API's answer into posts, newest first. Pure; unit-tested. */
export function mediaFromGraph(body: unknown): IgMedia[] {
  const rows = (body as { data?: unknown })?.data;
  if (!Array.isArray(rows)) return [];
  const out: IgMedia[] = [];
  for (const raw of rows) {
    if (!raw || typeof raw !== "object") continue;
    const m = raw as Record<string, unknown>;
    if (typeof m.id !== "string" || !m.id) continue;
    const kids = (m.children as { data?: unknown } | undefined)?.data;
    const images = m.media_type === "CAROUSEL_ALBUM" && Array.isArray(kids)
      ? kids.map((k) => (k && typeof k === "object" ? picture(k as Record<string, unknown>) : null)).filter((u): u is string => !!u)
      : [picture(m)].filter((u): u is string => !!u);
    // A carousel whose slides weren't returned still has its cover.
    if (!images.length) { const cover = picture(m); if (cover) images.push(cover); }
    out.push({
      id: m.id,
      kind: m.media_type === "CAROUSEL_ALBUM" ? "carousel" : m.media_type === "VIDEO" ? "video" : "image",
      caption: typeof m.caption === "string" ? m.caption : "",
      permalink: https(m.permalink),
      timestamp: typeof m.timestamp === "string" ? m.timestamp : null,
      images,
    });
  }
  return out.sort((a, b) => Date.parse(b.timestamp ?? "") - Date.parse(a.timestamp ?? "") || 0);
}

/** The account's most recent posts (at most `limit`, 1–50). Throws IgError. */
export async function igRecentMedia(accountId: string, o: { fetch?: Fetch; token?: string; hosts?: string[]; limit?: number } = {}): Promise<IgMedia[]> {
  const f = o.fetch ?? fetch, token = o.token ?? igToken();
  if (!token) throw new IgError("This server has no Instagram access token yet.");
  const { host } = await igAccount(accountId, { fetch: f, token, hosts: o.hosts });
  const limit = Math.max(1, Math.min(50, Math.round(o.limit ?? 30)));
  const body = await igCall(f, token, host, `${accountId}/media`, "GET", { fields: FIELDS, limit: String(limit) });
  return mediaFromGraph(body);
}
