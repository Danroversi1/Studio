// Posting a carousel to Instagram through Meta's content publishing API. SERVER ONLY.
// Three steps, as Meta documents them: a container for each image (Meta fetches the image
// from a public address), one carousel container naming those, then publish. The access
// token comes from the server's environment (INSTAGRAM_ACCESS_TOKEN), travels only in the
// Authorization header, and is never stored, logged or returned.
//
// Which host answers depends on how the token was issued (graph.facebook.com for a token
// from Facebook Login for Business or a business system user, graph.instagram.com for one
// from Instagram Login), so the account is looked up on each until one answers.

export const IG_VERSION = "v25.0";
export const IG_HOSTS = ["graph.facebook.com", "graph.instagram.com"];
export const IG_CAPTION_MAX = 2200;

type Fetch = typeof fetch;
type Json = Record<string, unknown>;

export class IgError extends Error {
  /** True when Instagram may have published even though no answer arrived. */
  constructor(message: string, readonly unsure = false, readonly code?: number) { super(message); }
}

export const igToken = () => (process.env.INSTAGRAM_ACCESS_TOKEN ?? "").trim();
export const igConfigured = () => igToken().length > 20;
export function igHosts(): string[] {
  const set = (process.env.INSTAGRAM_API_HOST ?? "").trim().toLowerCase();
  return IG_HOSTS.includes(set) ? [set, ...IG_HOSTS.filter((h) => h !== set)] : IG_HOSTS;
}

/** What Meta said went wrong, in its own words for the person where it offers them. */
export function igErrorText(body: unknown, status: number): { message: string; code?: number } {
  const e = (body as { error?: { message?: unknown; error_user_msg?: unknown; error_user_title?: unknown; code?: unknown } } | null)?.error;
  const say = [e?.error_user_title, e?.error_user_msg].filter((x): x is string => typeof x === "string" && !!x.trim()).join(": ");
  const raw = typeof e?.message === "string" ? e.message : "";
  const code = typeof e?.code === "number" ? e.code : undefined;
  const text = (say || raw || `Instagram answered with an error (${status}).`).replace(/\s+/g, " ").trim().slice(0, 300);
  return { message: code === 190 ? `Instagram didn't accept the access token. ${text}` : text, code };
}

export async function igCall(f: Fetch, token: string, host: string, path: string, method: "GET" | "POST", params: Record<string, string>): Promise<Json> {
  const url = new URL(`https://${host}/${IG_VERSION}/${path}`);
  const init: RequestInit = { method, headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal: AbortSignal.timeout(30_000) };
  if (method === "GET") for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  else init.body = new URLSearchParams(params);
  const res = await f(url, init);
  const body = (await res.json().catch(() => null)) as Json | null;
  if (!res.ok || !body || "error" in body) {
    const { message, code } = igErrorText(body, res.status);
    throw new IgError(message, false, code);
  }
  return body;
}

const idOf = (j: Json, what: string): string => {
  if (typeof j.id !== "string" || !j.id) throw new IgError(`Instagram gave no ${what}.`);
  return j.id;
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Find the host this token works on, and the account's name. */
export async function igAccount(accountId: string, o: { fetch?: Fetch; token?: string; hosts?: string[] } = {}): Promise<{ host: string; username: string }> {
  const f = o.fetch ?? fetch, token = o.token ?? igToken();
  if (!token) throw new IgError("This server has no Instagram access token yet.");
  let first: unknown;
  for (const host of o.hosts ?? igHosts()) {
    try {
      const j = await igCall(f, token, host, accountId, "GET", { fields: "username" });
      return { host, username: typeof j.username === "string" ? j.username : "" };
    } catch (e) { first ??= e; }
  }
  throw first instanceof IgError ? first : new IgError("Instagram couldn't be reached. Try again.");
}

/** Wait until a container is ready (Meta fetches and checks the image in the background). */
async function ready(f: Fetch, token: string, host: string, id: string, tries: number, pause: number) {
  for (let i = 0; i < tries; i++) {
    const j = await igCall(f, token, host, id, "GET", { fields: "status_code" });
    if (j.status_code === "FINISHED" || j.status_code === "PUBLISHED") return;
    if (j.status_code === "ERROR" || j.status_code === "EXPIRED") throw new IgError("Instagram couldn't use one of the slide images.");
    await sleep(pause);
  }
  throw new IgError("Instagram took too long to read the slide images. Nothing was posted; try again.");
}

export const sameCaption = (a: string, b: string) => a.replace(/\s+/g, " ").trim() === b.replace(/\s+/g, " ").trim();

/** The account's newest post with this caption, among its last few. Null when none matches. */
async function igFindByCaption(f: Fetch, token: string, host: string, accountId: string, caption: string): Promise<CarouselResult | null> {
  const j = await igCall(f, token, host, `${accountId}/media`, "GET", { fields: "id,caption,permalink", limit: "5" }).catch(() => null);
  const rows = Array.isArray(j?.data) ? (j.data as Json[]) : [];
  const hit = rows.find((m) => typeof m.id === "string" && typeof m.caption === "string" && sameCaption(m.caption, caption));
  if (!hit) return null;
  return { mediaId: hit.id as string, permalink: typeof hit.permalink === "string" && hit.permalink.startsWith("https://") ? hit.permalink : null };
}

export interface CarouselInput { accountId: string; host: string; images: { url: string; alt?: string }[]; caption: string }
export interface CarouselResult { mediaId: string; permalink: string | null }

/**
 * Publish one carousel. Throws IgError; `unsure` is set only when the publish request itself
 * got no answer, the one case where the post may be up without Studio knowing.
 */
export async function igPublishCarousel(input: CarouselInput, o: { fetch?: Fetch; token?: string; pause?: number } = {}): Promise<CarouselResult> {
  const f = o.fetch ?? fetch, token = o.token ?? igToken(), pause = o.pause ?? 1500;
  const { accountId, host } = input;
  if (!token) throw new IgError("This server has no Instagram access token yet.");
  if (input.images.length < 2 || input.images.length > 10) throw new IgError("A carousel needs between 2 and 10 images.");
  if (input.caption.length > IG_CAPTION_MAX) throw new IgError("The caption is longer than Instagram allows (2,200 characters).");

  const children: string[] = [];
  for (const img of input.images) {
    const base = { image_url: img.url, is_carousel_item: "true" };
    const alt = (img.alt ?? "").replace(/\s+/g, " ").trim().slice(0, 1000);
    let made: Json;
    try {
      made = await igCall(f, token, host, `${accountId}/media`, "POST", alt ? { ...base, alt_text: alt } : base);
    } catch (e) {
      // Alt text isn't accepted everywhere; the image matters more than its description.
      if (!alt || !(e instanceof IgError) || e.code === 190) throw e;
      made = await igCall(f, token, host, `${accountId}/media`, "POST", base);
    }
    children.push(idOf(made, "image container"));
  }
  for (const id of children) await ready(f, token, host, id, 12, pause);

  const carousel = idOf(await igCall(f, token, host, `${accountId}/media`, "POST", { media_type: "CAROUSEL", children: children.join(","), caption: input.caption }), "carousel container");
  await ready(f, token, host, carousel, 20, pause);

  let published: Json;
  try {
    published = await igCall(f, token, host, `${accountId}/media_publish`, "POST", { creation_id: carousel });
  } catch (e) {
    // Instagram sometimes refuses the publish request ("action is blocked", a rate or spam
    // notice) and publishes the post anyway, and an answer can also get lost on the way.
    // Either way the carousel container knows: if it says PUBLISHED, the post is up.
    if (e instanceof IgError && e.code === 190) throw e;
    const after = await igCall(f, token, host, carousel, "GET", { fields: "status_code" }).catch(() => null);
    if (after?.status_code === "PUBLISHED") return (await igFindByCaption(f, token, host, accountId, input.caption)) ?? { mediaId: "", permalink: null };
    if (e instanceof IgError) throw e;
    throw new IgError("Studio never heard back from Instagram. The post may or may not be up: check the account before posting again.", true);
  }
  const mediaId = idOf(published, "post");
  const link = await igCall(f, token, host, mediaId, "GET", { fields: "permalink" }).catch(() => null);
  return { mediaId, permalink: typeof link?.permalink === "string" && link.permalink.startsWith("https://") ? link.permalink : null };
}
