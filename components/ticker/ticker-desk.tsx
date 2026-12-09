"use client";
// The Ticker desk: the feed's concept, the board of numbers, adding a number, and the posts.
// A post is one reading: Studio builds the facts, the writer adds one line, a person approves.
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { addTickerNumber, decideTicker, editTicker, linkTickerKnowledge, linkTickerTreatment, refreshTickerBoard, saveTickerConcept, searchMarkets, setTickerNumber, unlinkTickerKnowledge, writeTicker } from "@/app/projects/[projectId]/ticker-actions";
import { defaultAudienceId, type Audience } from "@/lib/posts/audience";
import type { BoardRow, TickerConcept, TickerPostRow, TickerSources } from "@/lib/ticker/data";
import { PURPOSES, type TickerPurpose } from "@/lib/ticker/context";
import { DOC_MIME, SLIDES_MIME, exportText, googleConfig, withFilePermission } from "@/lib/google/client";
import { DEFAULT_FOLLOW, fmt, fmtDay, moveLine, TICKER_LABEL, TICKER_LIMIT, TICKER_ROLES, tickerText, type Check } from "@/lib/ticker/reading";
import type { TickerLayout, TickerTheme } from "@/lib/ticker/look";
import { drawSlide, SLIDE_FONTS, SLIDE_H, SLIDE_W, type SlideData } from "@/lib/ticker/render";
import { MARKET_TAGS, SIGNAL_PRESETS, type Adapter, type Market } from "@/lib/ticker/sources";

type R = { ok: true; note?: string; id?: string } | { ok: false; error: string };
type Run = (f: () => Promise<R>, after?: () => void) => void;

const ago = (iso: string) => {
  const h = (Date.now() - Date.parse(iso)) / 3_600_000;
  return h < 1 ? "just now" : h < 24 ? `${Math.round(h)} h ago` : `${Math.round(h / 24)} d ago`;
};
function copy(text: string) { void navigator.clipboard?.writeText(text); }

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


export function TickerDesk({ projectId, canEdit, aiReady, sources, theme, concept, board, topId, posts, audiences }: {
  projectId: string; canEdit: boolean; aiReady: boolean; sources: TickerSources; theme: TickerTheme; concept: TickerConcept; board: BoardRow[]; topId: string | null; posts: TickerPostRow[]; audiences: Audience[];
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
  return (
    <div className="flex flex-col gap-8">
      {msg && <p role={msg.kind === "error" ? "alert" : "status"} className={`text-sm ${msg.kind === "error" ? "text-danger" : "text-ok"}`}>{msg.text}</p>}
      <Concept projectId={projectId} canEdit={canEdit} concept={concept} pending={pending} run={run} />
      <DrawsOn projectId={projectId} canEdit={canEdit} sources={sources} pending={pending} run={run} />
      <LookLine projectId={projectId} theme={theme} />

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

      {canEdit && <AddNumber projectId={projectId} onBoard={new Set(board.map((b) => `${b.adapter}:${b.ref}`))} pending={pending} run={run} />}

      <section className="flex flex-col gap-4" aria-labelledby="tposts-h">
        <h2 id="tposts-h" className="display text-2xl">Posts</h2>
        {posts.length === 0 ? <p className="panel p-5 text-sm text-muted">No posts yet. Choose a number on the board and draft one.</p>
          : posts.map((p) => <TickerCard key={`${p.id}:${p.version}`} theme={theme} projectId={projectId} canEdit={canEdit} post={p} title={label.get(p.series_id) ?? p.reading.series.label} pending={pending} run={run} />)}
      </section>
    </div>
  );
}

function Concept({ projectId, canEdit, concept, pending, run }: { projectId: string; canEdit: boolean; concept: TickerConcept; pending: boolean; run: Run }) {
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
      </div>
      {canEdit && <button type="button" className="btn-primary mt-4 min-h-9" disabled={pending || !dirty} onClick={() => run(() => saveTickerConcept({ projectId, ...c }))}>Save concept</button>}
    </details>
  );
}

function AddNumber({ projectId, onBoard, pending, run }: { projectId: string; onBoard: Set<string>; pending: boolean; run: Run }) {
  const [tag, setTag] = useState(MARKET_TAGS[0][0]);
  const [found, setFound] = useState<Market[] | null>(null);
  const [finding, startFind] = useTransition();
  const [findErr, setFindErr] = useState("");
  const [link, setLink] = useState("");
  const [adapter, setAdapter] = useState<Exclude<Adapter, "polymarket">>("pypi");
  const [ref, setRef] = useState("");
  const add = (a: Adapter, r: string, label?: string) => run(() => addTickerNumber({ projectId, adapter: a, ref: r, label }));
  const find = () => startFind(async () => {
    setFindErr("");
    const r = await searchMarkets({ projectId, tag }).catch(() => ({ ok: false as const, error: "That didn't go through. Try again." }));
    if (r.ok) setFound(r.markets); else { setFound(null); setFindErr(r.error); }
  });
  return (
    <section className="panel flex flex-col gap-5 p-5" aria-labelledby="add-h">
      <h2 id="add-h" className="display text-2xl">Add a number</h2>
      <div className="flex flex-col gap-3">
        <h3 className="font-medium">Prediction markets</h3>
        <p className="help">Odds from Polymarket for one yes/no question. Studio reads the price; it never trades, and the ticker never tells anyone to. Markets about deaths, violence, crime, illness or election winners are left out.</p>
        <div className="flex flex-wrap items-center gap-2">
          <select className="field min-h-9 w-auto text-sm" value={tag} onChange={(e) => setTag(e.target.value)} aria-label="Topic">
            {MARKET_TAGS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <button type="button" className="btn min-h-9" disabled={finding} onClick={find}>{finding ? "Looking…" : "Find open markets"}</button>
          <span className="text-sm text-muted">or</span>
          <input className="field min-h-9 w-72 text-sm" placeholder="Paste a polymarket.com market link" value={link} onChange={(e) => setLink(e.target.value)} aria-label="Polymarket link" />
          <button type="button" className="btn min-h-9" disabled={pending || link.trim().length < 4} onClick={() => { add("polymarket", link); setLink(""); }}>Add</button>
        </div>
        {findErr && <p role="alert" className="text-sm text-danger">{findErr}</p>}
        {found && (
          <ul className="flex max-h-96 flex-col gap-[2px] overflow-y-auto bg-line">
            {found.map((m) => {
              const has = onBoard.has(`polymarket:${m.slug}`);
              return (
                <li key={m.slug} className="flex flex-wrap items-center gap-x-4 gap-y-1 bg-panel p-3 text-sm">
                  <span className="w-14 shrink-0 font-medium">{fmt(m.value, "%")}</span>
                  <span className="min-w-56 flex-1">{m.question}{m.event !== m.question && <span className="block text-xs text-muted">{m.event}</span>}</span>
                  <span className="text-xs text-muted">{m.volume ? `$${fmt(m.volume, "count")} traded` : ""}{m.ends ? ` · resolves ${fmtDay(m.ends.slice(0, 10))}` : ""}</span>
                  <button type="button" className="btn min-h-9" disabled={pending || has} onClick={() => add("polymarket", m.slug)}>{has ? "On the board" : "Add"}</button>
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

function TickerCard({ projectId, theme, canEdit, post, title, pending, run }: { theme: TickerTheme; projectId: string; canEdit: boolean; post: TickerPostRow; title: string; pending: boolean; run: Run }) {
  const [editing, setEditing] = useState(false);
  const initial = () => [...TICKER_ROLES.map((role) => post.slides.find((s) => s.role === role)?.text ?? ""), post.notes.caption ?? ""];
  const [texts, setTexts] = useState(initial);
  const blocked = post.checks.some((c) => !c.ok && c.block);
  const status = post.status === "approved" ? "Approved" : post.status === "rejected" ? "Set aside" : "Draft";
  const r = post.reading;
  const cap = TICKER_ROLES.length;
  return (
    <article className={`panel flex flex-col gap-4 p-5 ${post.status === "rejected" ? "opacity-60" : ""}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-medium">{title}</h3>
        <span className="text-xs text-muted">{status} · reading of {fmtDay(post.day)}{post.notes.audience ? ` · for ${post.notes.audience.name}` : ""} · {ago(post.created_at)}</span>
      </div>
      <SlideImages theme={theme} name={`${(post.notes.feed || "ticker").toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${post.day}`}
        data={{ feed: post.notes.feed ?? "", source: r.series.source_name, day: fmtDay(post.day), change: r.change, spark: r.spark, texts: texts.slice(0, TICKER_ROLES.length) }} />
      <div>
        <ol className="grid gap-[2px] bg-line sm:grid-cols-2">
          {TICKER_ROLES.map((role, i) => (
            <li key={role} className="flex flex-col gap-2 bg-panel p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="eyebrow text-[11px]">{TICKER_LABEL[role]}{role === "meaning" ? " · written" : role === "follow" ? "" : " · from the reading"}</span>
                {!editing && <button type="button" className="text-[11px] text-accent underline" onClick={() => copy(texts[i])}>Copy</button>}
              </div>
              {editing ? (
                <>
                  <textarea className="field min-h-32 flex-1 text-sm" value={texts[i]} maxLength={2000} onChange={(e) => setTexts((t) => t.map((x, j) => (j === i ? e.target.value : x)))} aria-label={TICKER_LABEL[role]} />
                  <span className={`text-[11px] ${texts[i].trim().length > TICKER_LIMIT[role] ? "text-danger" : "text-muted"}`}>{texts[i].trim().length} / {TICKER_LIMIT[role]}</span>
                </>
              ) : <p className="whitespace-pre-wrap text-sm">{texts[i]}</p>}
            </li>
          ))}
        </ol>
      </div>
      <div className="flex flex-col gap-1 text-sm">
        <span className="eyebrow text-[11px]">Caption</span>
        {editing ? <textarea className="field min-h-28 text-sm" value={texts[cap]} maxLength={2200} onChange={(e) => setTexts((t) => t.map((x, j) => (j === cap ? e.target.value : x)))} aria-label="Caption" />
          : <p className="whitespace-pre-wrap text-soft">{texts[cap]}</p>}
      </div>
      <Checks checks={post.checks} />
      {post.notes.drew_on && (post.notes.drew_on.treatment || post.notes.drew_on.knowledge.length > 0) && (
        <p className="text-xs text-muted">Drew on: {[post.notes.drew_on.treatment ? `the treatment (${post.notes.drew_on.treatment})` : "",
          ...post.notes.drew_on.knowledge.map((k) => `“${k.title}” from ${k.collection} (${k.purpose})`)].filter(Boolean).join("; ")}.</p>
      )}
      {post.notes.why?.length ? (
        <details className="text-xs text-muted"><summary className="cursor-pointer">Why the line says this</summary>
          <ul className="mt-1 list-disc pl-5">{post.notes.why.map((w, i) => <li key={i}>{w}</li>)}</ul>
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
            <button type="button" className="btn min-h-9" onClick={() => setEditing(true)}>Edit</button>
            {post.status !== "approved" && <button type="button" className="btn-primary min-h-9" disabled={pending || blocked} title={blocked ? "Fix what the checks found first" : undefined} onClick={() => run(() => decideTicker({ projectId, postId: post.id, status: "approved" }))}>Approve</button>}
            {post.status !== "rejected" && <button type="button" className="btn min-h-9" disabled={pending} onClick={() => run(() => decideTicker({ projectId, postId: post.id, status: "rejected" }))}>Set aside</button>}
            {post.status !== "draft" && <button type="button" className="btn min-h-9" disabled={pending} onClick={() => run(() => decideTicker({ projectId, postId: post.id, status: "draft" }))}>Back to draft</button>}
          </>
        ))}
        {post.model && <span className="text-[11px] text-muted">Slides 1–2 from the reading; slide 3 written with {/haiku/i.test(post.model) ? "Claude Haiku" : post.model}.</span>}
      </div>
    </article>
  );
}

/** Which look the slide images use, and how each color was chosen. */
function LookLine({ projectId, theme }: { projectId: string; theme: TickerTheme }) {
  const swatches: [string, string][] = [["Ground", theme.bg], ["Type", theme.ink], ["Accent", theme.accent], ["Up", theme.up], ["Down", theme.down]];
  return (
    <details className="panel p-5">
      <summary className="cursor-pointer font-medium">The look{theme.from ? `: ${theme.from}` : ""}{" "}
        <span className="text-sm font-normal text-muted">{theme.from ? `from Look & Feel · ${theme.layout} layout` : "Studio's own, until the film has a look direction"}</span>
        <span className="ml-3 inline-flex gap-1 align-middle" aria-hidden="true">{swatches.map(([k, c]) => <span key={k} className="inline-block size-4 border border-line-strong" style={{ background: c }} />)}</span>
      </summary>
      <div className="mt-4 flex flex-col gap-3 text-sm">
        <ul className="flex flex-wrap gap-x-5 gap-y-1">{swatches.map(([k, c]) => <li key={k} className="flex items-center gap-2"><span className="inline-block size-4 border border-line-strong" style={{ background: c }} aria-hidden="true" />{k} <span className="text-muted">{c}</span></li>)}</ul>
        {theme.how.length > 0 && <ul className="list-disc pl-5 text-xs text-muted">{theme.how.map((h, i) => <li key={i}>{h}</li>)}</ul>}
        <p className="help">
          The slide images take their colors from the film’s default direction in <Link className="underline" href={`/projects/${projectId}/treatment`}>Look &amp; Feel on the Treatment page</Link>.
          Label a palette color “background”, “text”, “accent”, “up” or “down” to give it that job; unlabelled colors are assigned by contrast and warmth.
          Words like “editorial” or “newspaper” in the intention give the left-aligned layout; otherwise the number is centered. You can switch layout per post.
        </p>
      </div>
    </details>
  );
}

/** The four slides as images: small previews, and full-size JPEGs to download. Drawn in the browser. */
function SlideImages({ theme, data, name }: { theme: TickerTheme; data: SlideData; name: string }) {
  const [layout, setLayout] = useState<TickerLayout>(theme.layout);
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
  function download(i: number) {
    const c = document.createElement("canvas");
    c.width = SLIDE_W; c.height = SLIDE_H;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    drawSlide(ctx, i, data, t);
    c.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = `${name}-${i + 1}.jpg`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }, "image/jpeg", 0.93);
  }
  return (
    <div className="flex flex-col gap-3">
      <ol className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <li key={i} className="flex flex-col gap-1">
            <canvas ref={(el) => { refs.current[i] = el; }} width={SLIDE_W / 2} height={SLIDE_H / 2} className="aspect-[4/5] w-full border border-line-strong" role="img" aria-label={`Slide ${i + 1}: ${data.texts[i] ?? ""}`} />
            <button type="button" className="self-start text-[11px] text-accent underline" onClick={() => download(i)}>Download slide {i + 1}</button>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <button type="button" className="btn min-h-9" onClick={() => [0, 1, 2, 3].forEach((i) => setTimeout(() => download(i), i * 350))}>Download all four (JPEG, 1080 × 1350)</button>
        <label className="flex items-center gap-2 text-muted">Layout
          <select className="field min-h-9 w-auto text-sm" value={layout} onChange={(e) => setLayout(e.target.value as TickerLayout)}>
            <option value="poster">Poster (centered)</option><option value="editorial">Editorial (left-aligned)</option>
          </select>
        </label>
      </div>
    </div>
  );
}

/** What the ticker draws on, the way a character does: the treatment and linked Knowledge Base collections. */
function DrawsOn({ projectId, canEdit, sources, pending, run }: { projectId: string; canEdit: boolean; sources: TickerSources; pending: boolean; run: Run }) {
  const cfg = googleConfig();
  const [status, setStatus] = useState("");
  const [err, setErr] = useState("");
  const linked = new Map(sources.links.map((l) => [l.collection_id, l]));
  const [purpose, setPurpose] = useState<Record<string, TickerPurpose>>({});
  const t = sources.treatment;
  async function read(x: TickerSources["treatments"][number]) {
    if (!cfg) return;
    setErr("");
    try {
      setStatus("Reading your treatment…");
      const text = await withFilePermission(cfg, x.fileId, x.kind === "doc" ? DOC_MIME : SLIDES_MIME, "Select your treatment so the ticker can draw on it", (tok) => exportText(tok, x.fileId));
      if (text.trim().split(/\s+/).filter(Boolean).length < 10) throw new Error("The treatment has almost no text to read.");
      setStatus("");
      run(() => linkTickerTreatment({ projectId, referenceId: x.id, title: x.title, text }));
    } catch (e) { setStatus(""); setErr(e instanceof Error ? e.message : "Couldn't read the treatment."); }
  }
  const summary = [t ? "the treatment" : "", sources.links.length ? `${sources.links.length} collection${sources.links.length === 1 ? "" : "s"}` : ""].filter(Boolean).join(" and ");
  return (
    <details className="panel p-5">
      <summary className="cursor-pointer font-medium">What the ticker draws on <span className="text-sm font-normal text-muted">{summary || "nothing yet: link your treatment and Knowledge Base, as you would for a character"}</span></summary>
      <div className="mt-4 flex flex-col gap-6 text-sm">
        <p className="help">These shape the one written line: what it notices in a number and how it says it. They never supply figures; every number on a post still comes from the reading.</p>
        <div className="flex flex-col gap-2">
          <h3 className="font-medium">Treatment</h3>
          {t ? <p>Linked: <span className="font-medium">{t.title}</span> <span className="text-muted">· {t.words.toLocaleString()} words kept{t.read_at ? ` · read ${ago(t.read_at)}` : ""}. Studio keeps the text as it was then; read it again after you change the document.</span></p>
            : <p className="text-muted">Not linked.</p>}
          {sources.treatments.length === 0 ? <p className="text-muted">This film has no Google Doc or Slides treatment yet. Add one on the <Link className="underline" href={`/projects/${projectId}/treatment`}>Treatment page</Link>, then link it here.</p>
            : !cfg ? <p className="text-warn">Google isn’t set up on this server, so the treatment can’t be read here.</p>
            : canEdit && (
              <div className="flex flex-wrap items-center gap-2">
                {sources.treatments.map((x) => <button key={x.id} type="button" className="btn min-h-9" disabled={pending || !!status} onClick={() => read(x)}>{status && "Reading…"}{!status && (t?.ref === x.id ? `Read “${x.title}” again` : `Link “${x.title}”`)}</button>)}
                {t && <button type="button" className="btn-quiet min-h-9" disabled={pending} onClick={() => run(() => linkTickerTreatment({ projectId, referenceId: null, text: null }))}>Unlink</button>}
              </div>
            )}
          {err && <p role="alert" className="text-danger">{err}</p>}
        </div>
        <div className="flex flex-col gap-2">
          <h3 className="font-medium">Knowledge Base</h3>
          {sources.collections.length === 0 ? <p className="text-muted">This film has no collections yet. Make one in the <Link className="underline" href={`/projects/${projectId}/knowledge`}>Knowledge Base</Link>, then link it here.</p> : (
            <ul className="flex flex-col gap-[2px] bg-line">
              {sources.collections.map((c) => {
                const l = linked.get(c.id);
                const p = purpose[c.id] ?? l?.purpose ?? (c.kind === "world" ? "background" : "viewpoint");
                return (
                  <li key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 bg-panel p-3">
                    <span className="min-w-48 flex-1">{c.name}{c.kind === "world" && <span className="text-muted"> · the film’s World</span>}{l && <span className="badge ml-2 bg-ok-soft text-ok">Linked</span>}</span>
                    <select className="field min-h-9 w-auto text-sm" value={p} disabled={!canEdit} aria-label={`What the ticker uses ${c.name} for`} title={PURPOSES.find(([k]) => k === p)?.[2]}
                      onChange={(e) => { const v = e.target.value as TickerPurpose; setPurpose((s) => ({ ...s, [c.id]: v })); if (l) run(() => linkTickerKnowledge({ projectId, collectionId: c.id, purpose: v, note: l.note })); }}>
                      {PURPOSES.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                    </select>
                    {canEdit && (l
                      ? <button type="button" className="btn-quiet min-h-9" disabled={pending} onClick={() => run(() => unlinkTickerKnowledge({ projectId, id: l.id }))}>Unlink</button>
                      : <button type="button" className="btn min-h-9" disabled={pending} onClick={() => run(() => linkTickerKnowledge({ projectId, collectionId: c.id, purpose: p }))}>Link</button>)}
                  </li>
                );
              })}
            </ul>
          )}
          <ul className="text-xs text-muted">{PURPOSES.map(([k, label, hint]) => <li key={k}><span className="text-soft">{label}:</span> {hint}</li>)}</ul>
        </div>
      </div>
    </details>
  );
}
