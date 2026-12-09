"use client";
// The Ticker desk: the feed's concept, the board of numbers, adding a number, and the posts.
// A post is one reading: Studio builds the facts, the writer adds one line, a person approves.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { addTickerNumber, decideTicker, editTicker, refreshTickerBoard, saveTickerConcept, searchMarkets, setTickerNumber, writeTicker } from "@/app/projects/[projectId]/ticker-actions";
import { defaultAudienceId, type Audience } from "@/lib/posts/audience";
import type { BoardRow, TickerConcept, TickerPostRow } from "@/lib/ticker/data";
import { DEFAULT_FOLLOW, fmt, fmtDay, moveLine, TICKER_LABEL, TICKER_LIMIT, TICKER_ROLES, tickerText, type Check, type Reading } from "@/lib/ticker/reading";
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

const figureOf = (r: Reading) => `${fmt(r.value, r.series.unit)}${r.basis === "avg7" ? " a day" : ""}`;

export function TickerDesk({ projectId, canEdit, aiReady, concept, board, topId, posts, audiences }: {
  projectId: string; canEdit: boolean; aiReady: boolean; concept: TickerConcept; board: BoardRow[]; topId: string | null; posts: TickerPostRow[]; audiences: Audience[];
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
          : posts.map((p) => <TickerCard key={`${p.id}:${p.version}`} projectId={projectId} canEdit={canEdit} post={p} title={label.get(p.series_id) ?? p.reading.series.label} pending={pending} run={run} />)}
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

function TickerCard({ projectId, canEdit, post, title, pending, run }: { projectId: string; canEdit: boolean; post: TickerPostRow; title: string; pending: boolean; run: Run }) {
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
      <div className="grid gap-4 lg:grid-cols-[16rem_1fr]">
        {/* A rough preview of slide 1: the figure, the line, the label. The real image is made elsewhere. */}
        <div className="flex aspect-[4/5] w-full max-w-64 flex-col justify-between border border-line-strong bg-ink p-5" aria-label="Preview of slide 1">
          <p className="eyebrow text-[11px]">{post.notes.feed || r.series.source_name}</p>
          <div>
            <p className="display text-5xl leading-none">{figureOf(r)}</p>
            <p className="mt-2 text-sm text-soft">{r.series.label}</p>
          </div>
          <div className={r.change == null ? "text-muted" : r.change > 0 ? "text-ok" : r.change < 0 ? "text-ember" : "text-muted"}>
            <Spark values={r.spark} className="h-12 w-full" />
            <p className="text-xs">{moveLine(r)}</p>
          </div>
        </div>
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
