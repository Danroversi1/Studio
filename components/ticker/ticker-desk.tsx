"use client";
// The Ticker desk: the feed's concept, the board of numbers, adding a number, and the posts.
// A post is one reading: Studio builds the facts, the writer adds one line, a person approves.
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { addTickerNumber, decideTicker, deleteTicker, setTickerTopic, draftMarketPost, editTicker, refreshTickerBoard, regenerateTickerSlide, saveTickerConcept, searchMarkets, setTickerKbVoice, setTickerLook, setTickerNumber, writeTicker } from "@/app/projects/[projectId]/ticker-actions";
import { defaultAudienceId, type Audience } from "@/lib/posts/audience";
import type { BoardRow, TickerConcept, TickerInstagram, TickerPostRow, TickerPublish } from "@/lib/ticker/data";
import { DEFAULT_FOLLOW, fmt, fmtDay, moveLine, TICKER_LABEL, TICKER_LIMIT, TICKER_ROLES, tickerText, type Check } from "@/lib/ticker/reading";
import type { SlideLook, TickerLayout, TickerTheme } from "@/lib/ticker/look";
import type { SlideInfo } from "@/lib/slide-match";
import { SlideLookPicker } from "./slide-look";
import { beginInstagramPost, checkInstagram, publishInstagramPost, uploadInstagramSlide } from "@/app/projects/[projectId]/ticker-publish-actions";
import { zipStore } from "@/lib/zip-write";
import { drawSlide, SLIDE_FONTS, SLIDE_H, SLIDE_W, type SlideData } from "@/lib/ticker/render";
import { marketTopics, topicTag, SIGNAL_PRESETS, type Adapter, type Market, type MarketSource } from "@/lib/ticker/sources";

type R = { ok: true; note?: string; id?: string } | { ok: false; error: string };
type Run = (f: () => Promise<R>, after?: () => void) => void;

const ago = (iso: string) => {
  const m = (Date.now() - Date.parse(iso)) / 60_000, h = m / 60;
  return m < 1 ? "just now" : h < 1 ? `${Math.round(m)} min ago` : h < 24 ? `${Math.round(h)} h ago` : `${Math.round(h / 24)} d ago`;
};
function copy(text: string) { void navigator.clipboard?.writeText(text); }

/** The four slides as full-size JPEGs (base64), drawn exactly as the previews are. */
async function slideJpegs(data: SlideData, t: TickerTheme): Promise<string[]> {
  await Promise.all(SLIDE_FONTS.map((f) => document.fonts.load(f))).catch(() => null);
  const out: string[] = [];
  for (let i = 0; i < 4; i++) {
    const c = document.createElement("canvas");
    c.width = SLIDE_W; c.height = SLIDE_H;
    const ctx = c.getContext("2d");
    if (!ctx) throw new Error("no canvas");
    drawSlide(ctx, i, data, t);
    const blob = await new Promise<Blob | null>((done) => c.toBlob(done, "image/jpeg", 0.93));
    if (!blob) throw new Error("no image");
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let bin = "";
    for (let j = 0; j < bytes.length; j += 0x8000) bin += String.fromCharCode(...bytes.subarray(j, j + 0x8000));
    out.push(btoa(bin));
  }
  return out;
}

/** The last 30 readings as a line. Decorative: the figures beside it say the same thing. */
function Spark({ values, className }: { values: number[]; className?: string }) {
  if (values.length < 2) return <span className="text-xs text-muted">—</span>;
  const lo = Math.min(...values), hi = Math.max(...values), span = hi - lo || 1;
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * 100).toFixed(1)},${(26 - ((v - lo) / span) * 24).toFixed(1)}`).join(" ");
  return (
    <svg viewBox="0 0 100 28" preserveAspectRatio="none" className={className ?? "h-7 w-24"} aria-hidden="true">
      <polyline points={pts} fill="none" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}


export function TickerDesk({ projectId, canEdit, aiReady, theme, look, deck, kbVoice, kbCount, concept, board, topId, posts, audiences, instagram, published, topics }: {
  projectId: string; canEdit: boolean; aiReady: boolean; theme: TickerTheme; look: SlideLook | null; deck: { fileId: string; slides: SlideInfo[] | null } | null;
  kbVoice: boolean; kbCount: number; concept: TickerConcept; board: BoardRow[]; topId: string | null; posts: TickerPostRow[]; audiences: Audience[];
  /** The Instagram account this film's Ticker posts to (null: none linked), and whether the server holds its token. */
  instagram: TickerInstagram | null; published: Record<string, TickerPublish>;
  /** Market categories this film added to the topic menu. */
  topics: string[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [audienceId, setAudienceId] = useState(defaultAudienceId(audiences));
  const run: Run = (f, after) => start(async () => {
    setMsg(null);
    const r = await f().catch(() => ({ ok: false as const, error: "That didn't go through. Try again." }));
    setMsg(r.ok ? { kind: "ok", text: r.note ?? "Done." } : { kind: "error", text: r.error });
    if (r.ok) { after?.(); router.refresh(); }
  });
  const label = new Map(board.map((b) => [b.id, b.label]));
  // Posts that reached Instagram live under their own tab, newest post first.
  const [tab, setTab] = useState<"open" | "posted">("open");
  const isPosted = (p: TickerPostRow) => published[p.id]?.status === "posted";
  const postedAt = (p: TickerPostRow) => Date.parse(published[p.id]?.posted_at ?? p.created_at);
  const waiting = posts.filter((p) => !isPosted(p)), done = posts.filter(isPosted).sort((a, b) => postedAt(b) - postedAt(a));
  const shown = tab === "posted" ? done : waiting;
  return (
    <div className="flex flex-col gap-8">
      {/* Stays in view while scrolling, so the answer to a button far down the page is seen. */}
      {msg && <p role={msg.kind === "error" ? "alert" : "status"} className={`sticky top-2 z-20 border border-line-strong bg-panel px-3 py-2 text-sm shadow-lg ${msg.kind === "error" ? "text-danger" : "text-ok"}`}>{msg.text}</p>}
      <Concept projectId={projectId} canEdit={canEdit} concept={concept} kbVoice={kbVoice} kbCount={kbCount} pending={pending} run={run} />
      <LookLine projectId={projectId} canEdit={canEdit} theme={theme} look={look} deck={deck} pending={pending} run={run} />
      {instagram && (
        <section className="panel flex flex-wrap items-center justify-between gap-3 p-4 text-sm" aria-label="Instagram">
          <p className="max-w-3xl">
            <span className="eyebrow mr-2 text-[11px]">Instagram</span>
            {instagram.ready
              ? <>Posts go to <strong>@{instagram.username || "the linked account"}</strong>, one at a time, only when you press &ldquo;Approve and post&rdquo; on a post and confirm. Nothing is scheduled.</>
              : <>Linked to <strong>@{instagram.username || "an account"}</strong>, but this server has no access token yet. Add <code>INSTAGRAM_ACCESS_TOKEN</code> in Vercel and redeploy.</>}
          </p>
          {canEdit && instagram.ready && <button type="button" className="btn min-h-9" disabled={pending} onClick={() => run(() => checkInstagram({ projectId }))}>{pending ? "Working…" : "Check the connection"}</button>}
        </section>
      )}

      <section className="flex flex-col gap-3" aria-labelledby="board-h">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="board-h" className="display text-2xl">The board</h2>
            <p className="help">Read once a day from each source, with no AI. Draft a post from any number; the biggest move of the week is marked.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {audiences.length > 0 && (
              <label className="flex items-center gap-2 text-sm text-muted">Write for
                <select className="field min-h-9 w-auto text-sm" value={audienceId} onChange={(e) => setAudienceId(e.target.value)}>
                  <option value="">a general reader</option>
                  {audiences.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </label>
            )}
            {canEdit && board.length > 0 && <button type="button" className="btn min-h-9" disabled={pending} onClick={() => run(() => refreshTickerBoard({ projectId }))}>{pending ? "Working…" : "Refresh readings"}</button>}
          </div>
        </div>
        {board.length === 0 ? <p className="panel p-5 text-sm text-muted">No numbers yet. Add a market or a signal below.</p> : (
          <ul className="flex flex-col gap-[2px] bg-line">
            {board.map((b) => {
              const r = b.reading;
              return (
                <li key={b.id} className={`flex flex-wrap items-center gap-x-5 gap-y-2 bg-panel p-4 ${b.paused ? "opacity-60" : ""}`}>
                  <div className="w-28 shrink-0">
                    <p className="display text-2xl leading-none">{r ? fmt(r.value, b.unit) : "—"}</p>
                    <p className="text-[11px] text-muted">{r ? (r.basis === "avg7" ? "a day, 7-day avg" : fmtDay(r.day).replace(/, \d{4}$/, "")) : "not read yet"}</p>
                  </div>
                  <div className="min-w-56 flex-1">
                    <p className="text-sm font-medium">{b.label}{b.id === topId && <span className="badge ml-2 bg-ember font-semibold text-ink">Biggest move</span>}</p>
                    <p className="text-xs text-muted">
                      {r ? moveLine(r) : ""} {b.source_url ? <a className="underline" href={b.source_url} target="_blank" rel="noreferrer">{b.source_name}</a> : b.source_name}
                      {b.last_success_at ? ` · read ${ago(b.last_success_at)}` : ""}{b.paused ? " · paused" : ""}
                    </p>
                    {b.last_error && <p className="text-xs text-warn">{b.last_error}</p>}
                  </div>
                  <span className={r?.change == null ? "text-muted" : r.change > 0 ? "text-ok" : r.change < 0 ? "text-ember" : "text-muted"}><Spark values={r?.spark ?? []} /></span>
                  {canEdit && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button type="button" className="btn-primary min-h-9" disabled={pending || !r || !aiReady} title={!aiReady ? "Writing isn't set up on this server" : !r ? "No reading yet" : undefined}
                        onClick={() => run(() => writeTicker({ projectId, seriesId: b.id, audienceId: audienceId || null }))}>Draft post</button>
                      <button type="button" className="btn-quiet min-h-9" disabled={pending} onClick={() => run(() => setTickerNumber({ projectId, id: b.id, action: b.paused ? "resume" : "pause" }))}>{b.paused ? "Resume" : "Pause"}</button>
                      <button type="button" className="btn-quiet min-h-9" disabled={pending} onClick={() => run(() => setTickerNumber({ projectId, id: b.id, action: "remove" }))}>Remove</button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {canEdit && <AddNumber topics={topics} projectId={projectId} onBoard={new Set(board.map((b) => `${b.adapter}:${b.ref}`))} drafted={new Set(posts.map((p) => `${p.reading.series.adapter}:${p.reading.series.ref}`))} pending={pending} run={run} aiReady={aiReady} audienceId={audienceId} />}

      <section className="flex flex-col gap-4" aria-labelledby="tposts-h">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="tposts-h" className="display text-2xl">Posts</h2>
          {(instagram || done.length > 0) && (
            <div role="tablist" aria-label="Posts" className="flex gap-1 text-sm">
              {([["open", `To review (${waiting.length})`], ["posted", `Posted (${done.length})`]] as const).map(([id, text]) => (
                <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? "btn-primary min-h-9" : "btn min-h-9"} onClick={() => setTab(id)}>{text}</button>
              ))}
            </div>
          )}
        </div>
        {shown.length === 0 ? <p className="panel p-5 text-sm text-muted">{tab === "posted" ? "Nothing has been posted to Instagram yet." : posts.length === 0 ? "No posts yet. Choose a number on the board and draft one." : "Nothing waiting. Choose a number on the board and draft a post."}</p>
          : shown.map((p) => <TickerCard key={`${p.id}:${p.version}`} instagram={instagram} publish={published[p.id] ?? null} theme={theme} projectId={projectId} canEdit={canEdit} aiReady={aiReady} post={p} title={label.get(p.series_id) ?? p.reading.series.label} pending={pending} run={run} />)}
      </section>
    </div>
  );
}

function Concept({ projectId, canEdit, concept, kbVoice, kbCount, pending, run }: { projectId: string; canEdit: boolean; concept: TickerConcept; kbVoice: boolean; kbCount: number; pending: boolean; run: Run }) {
  const [c, setC] = useState(concept);
  const set = (k: keyof TickerConcept) => (e: { target: { value: string } }) => setC((x) => ({ ...x, [k]: e.target.value }));
  const dirty = (Object.keys(c) as (keyof TickerConcept)[]).some((k) => c[k] !== concept[k]);
  return (
    <details className="panel p-5" open={!concept.name && !concept.promise}>
      <summary className="cursor-pointer font-medium">The feed{concept.name ? `: ${concept.name}` : ""} <span className="text-sm font-normal text-muted">{concept.promise || "name, promise and voice"}</span></summary>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <label className="flex flex-col"><span className="label">Feed name</span>
          <input className="field text-sm" maxLength={80} value={c.name} onChange={set("name")} disabled={!canEdit} placeholder="What the account is called" /></label>
        <label className="flex flex-col"><span className="label">Last slide</span>
          <input className="field text-sm" maxLength={180} value={c.follow} onChange={set("follow")} disabled={!canEdit} placeholder={DEFAULT_FOLLOW} /></label>
        <label className="flex flex-col md:col-span-2"><span className="label">Promise: what a follower gets, in a sentence</span>
          <textarea className="field min-h-16 text-sm" maxLength={400} value={c.promise} onChange={set("promise")} disabled={!canEdit} /></label>
        <label className="flex flex-col md:col-span-2"><span className="label">Voice notes for the one written line (there is no narrator; Studio enforces that)</span>
          <textarea className="field min-h-28 text-sm" maxLength={3000} value={c.voice} onChange={set("voice")} disabled={!canEdit} /></label>
        <div className="flex flex-col gap-1 md:col-span-2">
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={kbVoice} disabled={!canEdit || pending} onChange={(e) => { const on = e.target.checked; run(() => setTickerKbVoice({ projectId, on })); }} />
            <span>Feed the World from the Ticker, and write from its reports, web research and the Knowledge Base</span>
          </label>
          <p className="help">
            When you draft a post, the <Link className="underline" href={`/projects/${projectId}/world`}>World</Link> starts following the number&apos;s subject (news and reactions) and reads it at once; the topic then stays there, checked daily.
            The writer starts from those reports, searches the web (up to two searches a draft) for the articles behind them, and reads the research in the <Link className="underline" href={`/projects/${projectId}/knowledge`}>Knowledge Base</Link>.
            The caption lists the articles as sources; Studio keeps only sources it can match to a real search result. A draft costs about 2¢ to 3¢ with research (each web search is 1¢), against a tenth of a cent without. The World follows up to 30 topics.
          </p>
        </div>
      </div>
      {canEdit && <button type="button" className="btn-primary mt-4 min-h-9" disabled={pending || !dirty} onClick={() => run(() => saveTickerConcept({ projectId, ...c }))}>Save concept</button>}
    </details>
  );
}

/** How many posts one press drafts from the open-markets list (each is its own request, one after another). */
const DRAFT_BATCH = 6;
type DraftState = "waiting" | "working" | "done" | string; // any other string: what went wrong

function AddNumber({ projectId, topics, onBoard, drafted, pending, run, aiReady, audienceId }: { projectId: string; topics: string[]; onBoard: Set<string>; /** Numbers that already have a post. */ drafted: Set<string>; pending: boolean; run: Run; aiReady: boolean; audienceId: string }) {
  const router = useRouter();
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [drafting, setDrafting] = useState<Record<string, DraftState> | null>(null);
  const busy = !!drafting && Object.values(drafting).some((v) => v === "waiting" || v === "working");
  const toggle = (slug: string) => setChosen((c) => { const n = new Set(c); if (n.has(slug)) n.delete(slug); else if (n.size < DRAFT_BATCH) n.add(slug); return n; });
  /** One post per chosen market, one at a time, each sent to be written by itself. */
  async function draftChosen() {
    const keys = [...chosen];   // "<source>:<slug>", the same key the board uses
    setDrafting(Object.fromEntries(keys.map((x) => [x, "waiting"])));
    for (const slug of keys) {
      setDrafting((d) => ({ ...d, [slug]: "working" }));
      const [source, ...rest] = slug.split(":");
      const r = await draftMarketPost({ projectId, slug: rest.join(":"), source: source as MarketSource, audienceId: audienceId || null }).catch(() => ({ ok: false as const, error: "That didn't go through." }));
      setDrafting((d) => ({ ...d, [slug]: r.ok ? "done" : r.error }));
      if (r.ok) setChosen((c) => { const n = new Set(c); n.delete(slug); return n; });
      router.refresh();
    }
  }
  const menu = marketTopics(topics);
  const [tag, setTag] = useState(menu[0].tag);
  const [topic, setTopic] = useState("");
  const current = menu.find((t) => t.tag === tag) ?? menu[0];
  /** Add the typed category to the menu and select it. */
  const addTopic = () => {
    const label = topic.replace(/\s+/g, " ").trim(), t = topicTag(label);
    run(() => setTickerTopic({ projectId, label, on: true }), () => { if (t) setTag(menu.find((m) => m.label.toLowerCase() === label.toLowerCase())?.tag ?? t); setTopic(""); setFound(null); });
  };
  const [found, setFound] = useState<Market[] | null>(null);
  const [from, setFrom] = useState<"both" | MarketSource>("both");
  const [findNote, setFindNote] = useState("");
  const [linkFrom, setLinkFrom] = useState<MarketSource>("polymarket");
  const [finding, startFind] = useTransition();
  const [findErr, setFindErr] = useState("");
  const [link, setLink] = useState("");
  const [adapter, setAdapter] = useState<Exclude<Adapter, MarketSource>>("pypi");
  const [ref, setRef] = useState("");
  const add = (a: Adapter, r: string, label?: string) => run(() => addTickerNumber({ projectId, adapter: a, ref: r, label }));
  const find = () => startFind(async () => {
    setFindErr(""); setFindNote("");
    const r = await searchMarkets({ projectId, tag, sources: from === "both" ? ["polymarket", "kalshi"] : [from] }).catch(() => ({ ok: false as const, error: "That didn't go through. Try again." }));
    if (r.ok) { setFound(r.markets); setFindNote(r.note ?? ""); } else { setFound(null); setFindErr(r.error); }
  });
  return (
    <section className="panel flex flex-col gap-5 p-5" aria-labelledby="add-h">
      <h2 id="add-h" className="display text-2xl">Add a number</h2>
      <div className="flex flex-col gap-3">
        <h3 className="font-medium">Prediction markets</h3>
        <p className="help">Odds from Polymarket or Kalshi for one yes/no question. Studio reads the price; it never trades, and the ticker never tells anyone to. Markets about deaths, violence, crime, illness or election winners are left out.</p>
        <div className="flex flex-wrap items-center gap-2">
          <select className="field min-h-9 w-auto text-sm" value={current.tag} onChange={(e) => setTag(e.target.value)} aria-label="Topic">
            {menu.map((t) => <option key={t.tag} value={t.tag}>{t.label}</option>)}
          </select>
          <select className="field min-h-9 w-auto text-sm" value={from} onChange={(e) => { setFrom(e.target.value as typeof from); setFound(null); }} aria-label="Where to look">
            <option value="both">Polymarket and Kalshi</option>
            <option value="polymarket">Polymarket only</option>
            <option value="kalshi">Kalshi only</option>
          </select>
          <button type="button" className="btn min-h-9" disabled={finding} onClick={find}>{finding ? "Looking…" : "Find open markets"}</button>
          <span className="text-sm text-muted">or</span>
          <input className="field min-h-9 w-72 text-sm" placeholder={linkFrom === "kalshi" ? "Paste a kalshi.com market link" : "Paste a polymarket.com market link"} value={link}
            onChange={(e) => { const v = e.target.value; setLink(v); if (/kalshi\.com/i.test(v)) setLinkFrom("kalshi"); else if (/polymarket\.com/i.test(v)) setLinkFrom("polymarket"); }} aria-label="Market link" />
          <select className="field min-h-9 w-auto text-sm" value={linkFrom} onChange={(e) => setLinkFrom(e.target.value as MarketSource)} aria-label="Link from">
            <option value="polymarket">Polymarket</option>
            <option value="kalshi">Kalshi</option>
          </select>
          <button type="button" className="btn min-h-9" disabled={pending || link.trim().length < 4} onClick={() => { add(linkFrom, link); setLink(""); }}>Add</button>
        </div>
        <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (topic.trim().length >= 2 && !pending) addTopic(); }}>
          <label htmlFor="ticker-topic" className="text-sm text-muted">Add a category to the menu</label>
          <input id="ticker-topic" className="field min-h-9 w-56 text-sm" placeholder="e.g. Robotics" maxLength={30} value={topic} onChange={(e) => setTopic(e.target.value)} />
          <button type="submit" className="btn min-h-9" disabled={pending || topic.trim().length < 2}>Add category</button>
          {current.own && <button type="button" className="btn min-h-9" disabled={pending} onClick={() => run(() => setTickerTopic({ projectId, label: current.label, on: false }), () => { setTag(menu[0].tag); setFound(null); })}>Remove “{current.label}”</button>}
        </form>
        {findErr && <p role="alert" className="text-sm text-danger">{findErr}</p>}
        {findNote && <p role="status" className="text-sm text-muted">{findNote}</p>}
        {found && aiReady && (
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="btn-primary min-h-9" disabled={busy || pending || chosen.size === 0} onClick={draftChosen}>
              {busy ? `Drafting ${Object.values(drafting ?? {}).filter((v) => v !== "waiting" && v !== "working").length + 1} of ${Object.keys(drafting ?? {}).length}…` : chosen.size ? `Draft a post for each selected (${chosen.size})` : "Select markets to draft"}
            </button>
            <span className="text-xs text-muted">Tick up to {DRAFT_BATCH}. Each becomes its own post, written one after another (up to a minute each); the market leaves the board once its post is drafted. Posts appear below.</span>
          </div>
        )}
        {found && (
          <ul className="flex max-h-96 flex-col gap-[2px] overflow-y-auto bg-line">
            {found.map((m) => {
              const key = `${m.source}:${m.slug}`, has = onBoard.has(key), posted = drafted.has(key);
              return (
                <li key={key} className={`flex flex-wrap items-center gap-x-4 gap-y-1 p-3 text-sm ${chosen.has(key) ? "bg-panel-2" : "bg-panel"}`}>
                  {aiReady && <input type="checkbox" className="size-4" checked={chosen.has(key)} disabled={busy || posted || (!chosen.has(key) && chosen.size >= DRAFT_BATCH)} title={posted ? "This market already has a post" : undefined} onChange={() => toggle(key)} aria-label={`Select: ${m.question}`} />}
                  <span className="w-14 shrink-0 font-medium">{fmt(m.value, "%")}</span>
                  <span className="min-w-56 flex-1">{m.question}{posted && !drafting?.[key] && <span className="badge ml-2">Has a post</span>}{m.event !== m.question && <span className="block text-xs text-muted">{m.event}</span>}
                    {drafting?.[key] && <span role="status" className={`block text-xs ${drafting[key] === "done" ? "text-ok" : drafting[key] === "waiting" || drafting[key] === "working" ? "text-muted" : "text-danger"}`}>
                      {drafting[key] === "done" ? "✓ Draft ready, below." : drafting[key] === "working" ? "Researching and writing…" : drafting[key] === "waiting" ? "Waiting its turn" : drafting[key]}</span>}</span>
                  <span className="text-xs text-muted"><span className="badge mr-2">{m.source === "kalshi" ? "Kalshi" : "Polymarket"}</span>{m.volume ? `$${fmt(m.volume, "count")} traded` : m.contracts ? `${fmt(m.contracts, "count")} contracts traded` : ""}{m.ends ? ` · resolves ${fmtDay(m.ends.slice(0, 10))}` : ""}</span>
                  <button type="button" className="btn min-h-9" disabled={pending || busy || has} onClick={() => add(m.source, m.slug)}>{has ? "On the board" : "Add"}</button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <div className="flex flex-col gap-3">
        <h3 className="font-medium">AI and tech signals</h3>
        <p className="help">Public activity counts: how often a developer kit is downloaded, how much Hacker News is talking about a word.</p>
        <div className="flex flex-wrap gap-2">
          {SIGNAL_PRESETS.map((p) => {
            const has = onBoard.has(`${p.adapter}:${p.ref}`);
            return <button key={`${p.adapter}:${p.ref}`} type="button" className="chip" disabled={pending || has} title={p.label} onClick={() => add(p.adapter, p.ref, p.label)}>{has ? "✓ " : "+ "}{p.adapter === "hn" ? `HN “${p.ref}”` : `${p.ref} (${p.adapter === "pypi" ? "Python" : "npm"})`}</button>;
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select className="field min-h-9 w-auto text-sm" value={adapter} onChange={(e) => setAdapter(e.target.value as typeof adapter)} aria-label="Source">
            <option value="pypi">Python package downloads</option><option value="npm">npm package downloads</option><option value="hn">Hacker News stories mentioning</option>
          </select>
          <input className="field min-h-9 w-64 text-sm" placeholder={adapter === "hn" ? "a word or phrase" : "exact package name"} value={ref} onChange={(e) => setRef(e.target.value)} aria-label="Package or word" />
          <button type="button" className="btn min-h-9" disabled={pending || !ref.trim()} onClick={() => { add(adapter, ref); setRef(""); }}>Add</button>
        </div>
      </div>
    </section>
  );
}

function Checks({ checks }: { checks: Check[] }) {
  const bad = checks.filter((c) => !c.ok);
  return (
    <ul className="flex flex-col gap-1 text-xs">
      {bad.map((c) => <li key={c.id} className={c.block ? "text-danger" : "text-warn"}>{c.block ? "✗" : "!"} {c.message}</li>)}
      {!bad.length && <li className="text-ok">✓ All {checks.length} checks pass.</li>}
    </ul>
  );
}

function TickerCard({ projectId, theme, canEdit, aiReady, post, title, pending, run, instagram, publish }: { theme: TickerTheme; projectId: string; canEdit: boolean; aiReady: boolean; post: TickerPostRow; title: string; pending: boolean; run: Run; instagram: TickerInstagram | null; publish: TickerPublish | null }) {
  const [editing, setEditing] = useState(false);
  // Which field to put the cursor in when editing starts (0–3 the slides, 4 the caption).
  const [focus, setFocus] = useState<number | null>(null);
  const edit = (i: number | null) => { setFocus(i); setEditing(true); };
  const initial = () => [...TICKER_ROLES.map((role) => post.slides.find((s) => s.role === role)?.text ?? ""), post.notes.caption ?? ""];
  const [texts, setTexts] = useState(initial);
  const blocked = post.checks.some((c) => !c.ok && c.block);
  const status = post.status === "approved" ? "Approved" : post.status === "rejected" ? "Set aside" : "Draft";
  const r = post.reading;
  const cap = TICKER_ROLES.length;
  const [layout, setLayout] = useState<TickerLayout>(theme.layout);
  const data: SlideData = { feed: post.notes.feed ?? "", source: r.series.source_name, day: fmtDay(post.day), change: r.change, spark: r.spark, texts: texts.slice(0, TICKER_ROLES.length) };
  // Posting to Instagram: asked for, then confirmed, on this post only.
  const [confirming, setConfirming] = useState(false);
  const posted = publish?.status === "posted";
  const unsure = publish?.status === "unsure";
  const handle = instagram?.username ? `@${instagram.username}` : "Instagram";
  /** Approve if needed, draw and send the four slides as shown here, then publish the carousel. */
  async function sendToInstagram(): Promise<R> {
    if (post.status !== "approved") {
      const a = await decideTicker({ projectId, postId: post.id, status: "approved" });
      if (!a.ok) return a;
    }
    const b = await beginInstagramPost({ projectId, postId: post.id, force: unsure });
    if (!b.ok || !b.id) return b.ok ? { ok: false, error: "That didn't go through. Try again." } : b;
    let jpegs: string[];
    try { jpegs = await slideJpegs(data, { ...theme, layout }); } catch { return { ok: false, error: "This browser couldn't draw the slide images. Nothing was posted." }; }
    for (let i = 0; i < jpegs.length; i++) {
      const u = await uploadInstagramSlide({ projectId, publishId: b.id, index: i, jpeg: jpegs[i] });
      if (!u.ok) return u;
    }
    return publishInstagramPost({ projectId, publishId: b.id });
  }
  return (
    <article className={`panel flex flex-col gap-4 p-5 ${post.status === "rejected" ? "opacity-60" : ""}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-medium">{title}</h3>
        <span className="text-xs text-muted">{status} · reading of {fmtDay(post.day)}{post.notes.audience ? ` · for ${post.notes.audience.name}` : ""}{post.notes.research ? ` · ${post.notes.research.searches} web search${post.notes.research.searches === 1 ? "" : "es"}` : ""} · {ago(post.created_at)}</span>
      </div>
      <SlideImages theme={theme} name={`${(post.notes.feed || "ticker").toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${post.day}`}
        onEdit={canEdit && !posted && !editing ? edit : undefined}
        pending={pending} onRegenerate={canEdit && aiReady && !posted && !editing ? (i, feedback, done) => run(() => regenerateTickerSlide({ projectId, postId: post.id, slide: i, feedback, version: post.version }), done) : undefined}
        layout={layout} onLayout={setLayout} data={data} />
      <div>
        <ol className="grid gap-[2px] bg-line sm:grid-cols-2">
          {TICKER_ROLES.map((role, i) => (
            <li key={role} className="flex flex-col gap-2 bg-panel p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="eyebrow text-[11px]">{TICKER_LABEL[role]}{role === "meaning" ? " · written from research" : role === "follow" ? "" : " · from the reading"}</span>
                {!editing && <button type="button" className="text-[11px] text-accent underline" onClick={() => copy(texts[i])}>Copy</button>}
              </div>
              {editing ? (
                <>
                  <textarea className="field min-h-32 flex-1 text-sm" value={texts[i]} maxLength={2000} autoFocus={focus === i} ref={focus === i ? (el) => el?.scrollIntoView({ block: "center", behavior: "smooth" }) : undefined} onChange={(e) => setTexts((t) => t.map((x, j) => (j === i ? e.target.value : x)))} aria-label={TICKER_LABEL[role]} />
                  <span className={`text-[11px] ${texts[i].trim().length > TICKER_LIMIT[role] ? "text-danger" : "text-muted"}`}>{texts[i].trim().length} / {TICKER_LIMIT[role]}</span>
                </>
              ) : <p className="whitespace-pre-wrap text-sm">{texts[i]}</p>}
            </li>
          ))}
        </ol>
      </div>
      <div className="flex flex-col gap-1 text-sm">
        <CaptionHead pending={pending} onEdit={canEdit && !posted && !editing ? () => edit(TICKER_ROLES.length) : undefined} onRegenerate={canEdit && aiReady && !posted && !editing ? (feedback, done) => run(() => regenerateTickerSlide({ projectId, postId: post.id, slide: TICKER_ROLES.length, feedback, version: post.version }), done) : undefined} />
        {editing ? <textarea className="field min-h-56 text-sm" value={texts[cap]} maxLength={2200} autoFocus={focus === cap} onChange={(e) => setTexts((t) => t.map((x, j) => (j === cap ? e.target.value : x)))} aria-label="Caption" />
          : <p className="whitespace-pre-wrap text-soft">{texts[cap]}</p>}
      </div>
      <Checks checks={post.checks} />
      {post.notes.why?.length ? (
        <details className="text-xs text-muted"><summary className="cursor-pointer">Why the explanation says this</summary>
          <ul className="mt-1 list-disc pl-5">{post.notes.why.map((w, i) => <li key={i}>{w}</li>)}</ul>
        </details>
      ) : null}
      {post.notes.sources?.length ? (
        <div className="text-xs"><span className="eyebrow text-[11px]">Sources the explanation was built from</span>
          <ul className="mt-1 list-disc pl-5 text-muted">{post.notes.sources.map((x, i) => (
            <li key={i}>{x.url ? <a className="underline" href={x.url} target="_blank" rel="noopener noreferrer nofollow">{[x.outlet, x.date].filter(Boolean).join(", ")}</a> : [x.outlet, x.date].filter(Boolean).join(", ")}: {x.reported}{x.bears ? ` ${x.bears}` : ""}</li>
          ))}</ul>
        </div>
      ) : post.notes.research ? <p className="text-xs text-warn">{post.notes.research.note ?? "The research found no article Studio could verify, so this post lists no sources. Read it with that in mind, or regenerate slide 3."}</p> : null}
      {post.notes.drew_on?.length ? (
        <div className="text-xs text-muted"><span className="eyebrow text-[11px]">Drew on</span>
          <ul className="mt-1 list-disc pl-5">{post.notes.drew_on.map((w, i) => <li key={i}>{w}</li>)}</ul>
        </div>
      ) : null}
      {post.notes.feedback?.length ? (
        <details className="text-xs text-muted"><summary className="cursor-pointer">Feedback given ({post.notes.feedback.length})</summary>
          <ul className="mt-1 list-disc pl-5">{post.notes.feedback.map((f, i) => <li key={i}>Slide {f.slide}: {f.text}</li>)}</ul>
        </details>
      ) : null}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <button type="button" className="btn min-h-9" onClick={() => copy(`${tickerText(post.slides)}\n\nCaption\n${post.notes.caption ?? ""}`)}>Copy all</button>
        {canEdit && (editing ? (
          <>
            <button type="button" className="btn-primary min-h-9" disabled={pending} onClick={() => { run(() => editTicker({ projectId, postId: post.id, texts, version: post.version })); setEditing(false); }}>Save and check</button>
            <button type="button" className="btn min-h-9" onClick={() => { setTexts(initial()); setEditing(false); }}>Cancel</button>
          </>
        ) : (
          <>
            {!posted && <button type="button" className="btn min-h-9" onClick={() => edit(null)}>Edit the copy</button>}
            {post.status !== "approved" && <button type="button" className="btn-primary min-h-9" disabled={pending || blocked} title={blocked ? "Fix what the checks found first" : undefined} onClick={() => run(() => decideTicker({ projectId, postId: post.id, status: "approved" }))}>Approve</button>}
            {post.status !== "rejected" && !posted && <button type="button" className="btn min-h-9" disabled={pending} onClick={() => run(() => decideTicker({ projectId, postId: post.id, status: "rejected" }))}>Set aside</button>}
            {post.status !== "draft" && !posted && <button type="button" className="btn min-h-9" disabled={pending} onClick={() => run(() => decideTicker({ projectId, postId: post.id, status: "draft" }))}>Back to draft</button>}
            {post.status === "rejected" && !posted && <button type="button" className="btn min-h-9 text-danger" disabled={pending} onClick={() => run(() => deleteTicker({ projectId, postId: post.id }))}>Delete</button>}
          </>
        ))}
        {canEdit && !editing && instagram && !posted && post.status !== "rejected" && !confirming && (
          <button type="button" className="btn-primary min-h-9" disabled={pending || blocked || !instagram.ready}
            title={!instagram.ready ? "This server has no Instagram access token yet" : blocked ? "Fix what the checks found first" : undefined}
            onClick={() => setConfirming(true)}>{unsure ? "Post again to Instagram" : post.status === "approved" ? "Post to Instagram" : "Approve and post"}</button>
        )}
        {post.model && <span className="text-[11px] text-muted">Slides 1–2 from the reading; slide 3 and the caption written with {/haiku/i.test(post.model) ? "Claude Haiku" : post.model}. “Regenerate…” under a slide or beside the caption rewrites it from your feedback.</span>}
      </div>
      {confirming && (
        <div role="group" aria-label="Confirm posting to Instagram" className="flex flex-wrap items-center gap-2 border border-line-strong p-3 text-sm">
          <p className="min-w-56 flex-1">{post.status === "approved" ? "Post" : "Approve and post"} these four slides and the caption to <strong>{handle}</strong>? It goes public right away, and Studio can&rsquo;t take it down or edit it afterwards.{unsure ? " Check the account first: the last attempt may already be up." : ""}</p>
          <button type="button" className="btn-primary min-h-9" disabled={pending} onClick={() => { setConfirming(false); run(sendToInstagram); }}>Post now</button>
          <button type="button" className="btn min-h-9" onClick={() => setConfirming(false)}>Cancel</button>
        </div>
      )}
      {posted && <p className="text-sm text-ok">Posted to {handle}{publish?.posted_at ? ` ${ago(publish.posted_at)}` : ""}.{publish?.permalink ? <> <a className="underline" href={publish.permalink} target="_blank" rel="noopener noreferrer">View on Instagram</a></> : null}</p>}
      {!posted && publish && (publish.status === "failed" || unsure) && publish.error && <p className={`text-xs ${unsure ? "text-warn" : "text-muted"}`}>Last try to post ({ago(publish.created_at)}): {publish.error}</p>}
    </article>
  );
}

/** The caption's label, with a field to regenerate it from feedback. */
function CaptionHead({ pending, onEdit, onRegenerate }: { pending: boolean; onEdit?: () => void; onRegenerate?: (feedback: string, done: () => void) => void }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-x-3">
        <span className="eyebrow text-[11px]">Caption</span>
        {onEdit && <button type="button" className="text-[11px] text-accent underline" onClick={onEdit}>Edit</button>}
        {onRegenerate && <button type="button" className="text-[11px] text-accent underline" aria-expanded={open} onClick={() => setOpen((o) => !o)}>{open ? "Close" : "Regenerate…"}</button>}
      </div>
      {onRegenerate && open && (
        <div className="flex flex-col gap-1">
          <textarea className="field min-h-20 text-xs" maxLength={600} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Go deeper on the second report; end on what to watch next" aria-label="Feedback for the caption" />
          <button type="button" className="btn-primary min-h-8 self-start px-2 text-xs" disabled={pending || note.trim().length < 3} onClick={() => onRegenerate(note, () => { setNote(""); setOpen(false); })}>{pending ? "Working…" : "Regenerate caption"}</button>
        </div>
      )}
    </div>
  );
}

/** Which look the slide images use, and how each color was chosen. */
function LookLine({ projectId, canEdit, theme, look, deck, pending, run }: {
  projectId: string; canEdit: boolean; theme: TickerTheme; look: SlideLook | null; deck: { fileId: string; slides: SlideInfo[] | null } | null; pending: boolean; run: Run;
}) {
  const [picking, setPicking] = useState(false);
  const swatches: [string, string][] = [["Ground", theme.bg], ["Type", theme.ink], ["Accent", theme.accent], ["Up", theme.up], ["Down", theme.down]];
  const fromSlide = theme.source === "slide";
  return (
    <details className="panel p-5">
      <summary className="cursor-pointer font-medium">The look{theme.from ? `: ${theme.from}` : ""}{" "}
        <span className="text-sm font-normal text-muted">{fromSlide ? `from your treatment · ${theme.layout} layout` : theme.from ? `from Look & Feel · ${theme.layout} layout` : deck ? "Studio's own, until you pick a slide of your treatment" : "Studio's own, until the film has a treatment or a look direction"}</span>
        <span className="ml-3 inline-flex gap-1 align-middle" aria-hidden="true">{swatches.map(([k, c]) => <span key={k} className="inline-block size-4 border border-line-strong" style={{ background: c }} />)}</span>
      </summary>
      <div className="mt-4 flex flex-col gap-3 text-sm">
        <ul className="flex flex-wrap gap-x-5 gap-y-1">{swatches.map(([k, c]) => <li key={k} className="flex items-center gap-2"><span className="inline-block size-4 border border-line-strong" style={{ background: c }} aria-hidden="true" />{k} <span className="text-muted">{c}</span></li>)}</ul>
        {theme.how.length > 0 && <ul className="list-disc pl-5 text-xs text-muted">{theme.how.map((h, i) => <li key={i}>{h}</li>)}</ul>}
        {canEdit && (deck ? (
          <div className="flex flex-col gap-3 border-t border-line pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className={picking ? "btn min-h-9" : "btn-primary min-h-9"} onClick={() => setPicking((p) => !p)}>{picking ? "Close" : look ? "Pick a different slide" : "Pick a slide of your treatment"}</button>
              {look && <button type="button" className="btn min-h-9" disabled={pending} onClick={() => run(() => setTickerLook({ projectId, look: null }), () => setPicking(false))}>Stop using the slide</button>}
            </div>
            {picking && <SlideLookPicker projectId={projectId} fileId={deck.fileId} slides={deck.slides} current={look} pending={pending}
              onPick={(l) => run(() => setTickerLook({ projectId, look: l }), () => setPicking(false))} />}
          </div>
        ) : (
          <p className="help border-t border-line pt-3">To take the look from your treatment, link a Google Slides treatment on the <Link className="underline" href={`/projects/${projectId}/treatment`}>Treatment page</Link>. Then pick one of its slides here.</p>
        ))}
        <p className="help">
          {fromSlide ? "The slide images take their colors from the treatment slide you picked. " : "Pick a slide of your treatment and the slide images take its colors. "}
          Without a slide, they follow the film’s default direction in <Link className="underline" href={`/projects/${projectId}/treatment`}>Look &amp; Feel on the Treatment page</Link>:
          label a palette color “background”, “text”, “accent”, “up” or “down” to give it that job, and words like “editorial” or “newspaper” in the intention give the editorial layout (a top rule and a smaller figure).
          You can switch layout per post.
        </p>
      </div>
    </details>
  );
}

/** The four slides as images: small previews, and full-size JPEGs to download. Drawn in the browser. */
function SlideImages({ theme, layout, onLayout, data, name, pending, onEdit, onRegenerate }: {
  theme: TickerTheme; data: SlideData; name: string; pending?: boolean;
  /** Poster or editorial; kept by the card so a post to Instagram uses the layout shown. */
  layout: TickerLayout; onLayout: (l: TickerLayout) => void;
  /** Open this slide's text for editing by hand. */
  onEdit?: (slide: number) => void;
  /** Rewrite one slide from feedback; `done` runs once it has been saved. */
  onRegenerate?: (slide: number, feedback: string, done: () => void) => void;
}) {
  const [notes, setNotes] = useState(["", "", "", ""]);
  const [open, setOpen] = useState<number | null>(null);
  const note = (i: number, v: string) => setNotes((n) => n.map((x, j) => (j === i ? v : x)));
  const [fonts, setFonts] = useState(false);
  const refs = useRef<(HTMLCanvasElement | null)[]>([]);
  const t = { ...theme, layout };
  const key = JSON.stringify([t, data]);
  useEffect(() => {
    let live = true;
    Promise.all(SLIDE_FONTS.map((f) => document.fonts.load(f))).catch(() => null).then(() => { if (live) setFonts(true); });
    return () => { live = false; };
  }, []);
  useEffect(() => {
    refs.current.forEach((c, i) => {
      const ctx = c?.getContext("2d");
      if (!c || !ctx) return;
      ctx.setTransform(c.width / SLIDE_W, 0, 0, c.height / SLIDE_H, 0, 0);
      drawSlide(ctx, i, data, t);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, fonts]);
  // Downloads are made inside the click, synchronously: a browser lets a page download one file
  // after an awaited step, then quietly blocks the rest as "automatic downloads".
  function jpegBytes(i: number): Uint8Array | null {
    const c = document.createElement("canvas");
    c.width = SLIDE_W; c.height = SLIDE_H;
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    drawSlide(ctx, i, data, t);
    const bin = atob(c.toDataURL("image/jpeg", 0.93).split(",")[1] ?? "");
    const out = new Uint8Array(bin.length);
    for (let j = 0; j < bin.length; j++) out[j] = bin.charCodeAt(j);
    return out;
  }
  function save(bytes: Uint8Array, type: string, file: string) {
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
    const a = document.createElement("a");
    a.href = url; a.download = file;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
  function download(i: number) {
    const b = jpegBytes(i);
    if (b) save(b, "image/jpeg", `${name}-${i + 1}.jpg`);
  }
  function downloadAll() {
    const files = [0, 1, 2, 3].map((i) => ({ name: `${name}-${i + 1}.jpg`, data: jpegBytes(i) })).filter((f): f is { name: string; data: Uint8Array } => !!f.data);
    if (files.length) save(zipStore(files), "application/zip", `${name}.zip`);
  }
  return (
    <div className="flex flex-col gap-3">
      <ol className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <li key={i} className="flex flex-col gap-1">
            <canvas ref={(el) => { refs.current[i] = el; }} width={SLIDE_W / 2} height={SLIDE_H / 2} className="aspect-[4/5] w-full border border-line-strong" role="img" aria-label={`Slide ${i + 1}: ${data.texts[i] ?? ""}`} />
            <div className="flex flex-wrap gap-x-3">
              <button type="button" className="text-[11px] text-accent underline" onClick={() => download(i)}>Download slide {i + 1}</button>
              {onEdit && <button type="button" className="text-[11px] text-accent underline" onClick={() => onEdit(i)}>Edit text</button>}
              {onRegenerate && <button type="button" className="text-[11px] text-accent underline" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>{open === i ? "Close" : "Regenerate…"}</button>}
            </div>
            {onRegenerate && open === i && (
              <div className="flex flex-col gap-1">
                <textarea className="field min-h-20 text-xs" maxLength={600} value={notes[i]} onChange={(e) => note(i, e.target.value)}
                  placeholder={["Lead with what it measures", "Shorter; drop the range", "More direct. Tie it to the news", "Make the invitation warmer"][i]} aria-label={`Feedback for slide ${i + 1}`} />
                <button type="button" className="btn-primary min-h-8 self-start px-2 text-xs" disabled={pending || notes[i].trim().length < 3}
                  onClick={() => onRegenerate(i, notes[i], () => { note(i, ""); setOpen(null); })}>{pending ? "Working…" : `Regenerate slide ${i + 1}`}</button>
              </div>
            )}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <button type="button" className="btn min-h-9" onClick={downloadAll}>Download all four (ZIP of JPEGs, 1080 × 1350)</button>
        <label className="flex items-center gap-2 text-muted">Layout
          <select className="field min-h-9 w-auto text-sm" value={layout} onChange={(e) => onLayout(e.target.value as TickerLayout)}>
            <option value="poster">Poster (big figure)</option><option value="editorial">Editorial (top rule, smaller figure)</option>
          </select>
        </label>
      </div>
    </div>
  );
}
