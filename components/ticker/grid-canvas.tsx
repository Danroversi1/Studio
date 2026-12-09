"use client";
// The grid workshop: an open canvas (drag to pan, pinch or Ctrl + scroll to zoom) holding the
// profile as Instagram would show it, and every post as its own frame with all its slides.
// What is on Instagram comes from the account itself; Studio's posts are drawn here exactly as
// they will be posted. The planned order and where frames sit are kept in this browser.
// No AI, nothing is posted or saved to the server from here.
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { IgMedia } from "@/lib/instagram/media";
import type { TickerPostRow, TickerPublish } from "@/lib/ticker/data";
import { gridItems, movePlan, type GridItem } from "@/lib/ticker/grid";
import type { TickerTheme } from "@/lib/ticker/look";
import { fmtDay, TICKER_ROLES } from "@/lib/ticker/reading";
import { drawSlide, SLIDE_FONTS, SLIDE_H, SLIDE_W, type SlideData } from "@/lib/ticker/render";

// ---- Drawing Studio's slides once, as small JPEGs (shared by the grid and the frames) ----
const SCALE = 0.4;
const drawn = new Map<string, Promise<string[]>>();
let queue: Promise<unknown> = Promise.resolve();
let fontsReady: Promise<unknown> | null = null;

function slideData(p: TickerPostRow): SlideData {
  const texts = TICKER_ROLES.map((role) => p.slides.find((s) => s.role === role)?.text ?? "");
  return { feed: p.notes.feed ?? "", source: p.reading.series.source_name, day: fmtDay(p.day), change: p.reading.change, spark: p.reading.spark, texts };
}

function drawPost(p: TickerPostRow, theme: TickerTheme): Promise<string[]> {
  const key = `${p.id}:${p.version}:${JSON.stringify(theme)}`;
  const had = drawn.get(key);
  if (had) return had;
  fontsReady ??= Promise.all(SLIDE_FONTS.map((f) => document.fonts.load(f))).catch(() => null);
  // One post at a time, so a long list doesn't freeze the page.
  const job = queue.then(() => fontsReady).then(async () => {
    const data = slideData(p), out: string[] = [];
    for (let i = 0; i < TICKER_ROLES.length; i++) {
      const c = document.createElement("canvas");
      c.width = Math.round(SLIDE_W * SCALE); c.height = Math.round(SLIDE_H * SCALE);
      const ctx = c.getContext("2d");
      if (!ctx) break;
      ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
      drawSlide(ctx, i, data, theme);
      const blob = await new Promise<Blob | null>((done) => c.toBlob(done, "image/jpeg", 0.88));
      if (blob) out.push(URL.createObjectURL(blob));
      await new Promise((r) => setTimeout(r, 0));
    }
    return out;
  });
  queue = job.catch(() => null);
  drawn.set(key, job);
  return job;
}

function useSlides(p: TickerPostRow | undefined, theme: TickerTheme): string[] | null {
  const [urls, setUrls] = useState<string[] | null>(null);
  useEffect(() => {
    if (!p) return;
    let live = true;
    drawPost(p, theme).then((u) => { if (live) setUrls(u); }).catch(() => { if (live) setUrls([]); });
    return () => { live = false; };
  }, [p, theme]);
  return urls;
}

// ---- Layout (canvas units: pixels at 100%) ----
const TILE_W = 180, TILE_H = 240, GAP = 3, PAD = 24;
const GRID_HEAD = 150;
const SLIDE_PX_W = 216, SLIDE_PX_H = 270, SLIDE_GAP = 8, UNIT_PAD = 16, UNIT_HEAD = 44, UNIT_FOOT = 96;
const COL_GAP = 120, ROW_GAP = 48, SECTION_HEAD = 70;

type Pt = { x: number; y: number };
type Box = Pt & { w: number; h: number };

const gridSize = (n: number) => ({ w: PAD * 2 + 3 * TILE_W + 2 * GAP, h: GRID_HEAD + PAD + Math.max(1, Math.ceil(n / 3)) * (TILE_H + GAP) + PAD });
const unitSize = (slides: number) => ({ w: UNIT_PAD * 2 + Math.max(1, slides) * SLIDE_PX_W + (Math.max(1, slides) - 1) * SLIDE_GAP, h: UNIT_HEAD + UNIT_PAD + SLIDE_PX_H + UNIT_FOOT });
const slideCount = (it: GridItem) => (it.source === "instagram" ? Math.max(1, it.media.images.length) : TICKER_ROLES.length);

interface Saved { plan: string[]; pos: Record<string, Pt>; showSetAside: boolean; showPlanned: boolean; tile: "3:4" | "1:1" }
const DEFAULTS: Saved = { plan: [], pos: {}, showSetAside: false, showPlanned: true, tile: "3:4" };

export function GridCanvas({ projectId, theme, posts, published, titles, username, media, mediaNote }: {
  projectId: string; theme: TickerTheme; posts: TickerPostRow[]; published: Record<string, TickerPublish & { media_id?: string | null }>;
  /** The board's label for each series, by series id. */
  titles: Record<string, string>;
  username: string | null; media: IgMedia[] | null;
  /** Why Instagram's own posts aren't shown, if they aren't. */
  mediaNote: string | null;
}) {
  const storeKey = `studio:ticker-grid:${projectId}`;
  const [saved, setSaved] = useState<Saved>(DEFAULTS);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    try { const raw = localStorage.getItem(storeKey); if (raw) setSaved({ ...DEFAULTS, ...(JSON.parse(raw) as Partial<Saved>) }); } catch { /* keep defaults */ }
    setLoaded(true);
  }, [storeKey]);
  useEffect(() => { if (loaded) try { localStorage.setItem(storeKey, JSON.stringify(saved)); } catch { /* full or blocked */ } }, [saved, loaded, storeKey]);
  const patch = (p: Partial<Saved>) => setSaved((s) => ({ ...s, ...p }));

  const byId = useMemo(() => new Map(posts.map((p) => [p.id, p])), [posts]);
  const { planned, live, plan } = useMemo(() => gridItems({ posts, published, media, plan: saved.plan, showSetAside: saved.showSetAside }), [posts, published, media, saved.plan, saved.showSetAside]);
  const grid = saved.showPlanned ? [...planned, ...live] : live;
  const move = (id: string, to: number) => patch({ plan: movePlan(plan, id, to) });

  // Default places: the profile on the left, then a column of planned posts and one of live posts.
  const frames = useMemo(() => {
    const out: Record<string, Box> = {};
    const g = gridSize(grid.length);
    out.grid = { x: 0, y: 0, ...g };
    const colX = [g.w + COL_GAP, 0];
    const widest = (items: GridItem[]) => Math.max(unitSize(4).w, ...items.map((it) => unitSize(slideCount(it)).w));
    colX[1] = colX[0] + (planned.length ? widest(planned) + COL_GAP : 0);
    ([[planned, colX[0]], [live, colX[1]]] as const).forEach(([items, x]) => {
      let y = SECTION_HEAD;
      for (const it of items) { const s = unitSize(slideCount(it)); out[it.key] = { x, y, ...s }; y += s.h + ROW_GAP; }
    });
    for (const [k, p] of Object.entries(saved.pos)) if (out[k]) out[k] = { ...out[k], ...p };
    return { boxes: out, sections: [planned.length ? { x: colX[0], label: `Planned in Studio (${planned.length})` } : null, live.length ? { x: colX[1], label: `${media ? "On Instagram" : "Posted from Studio"} (${live.length})` } : null].filter(Boolean) as { x: number; label: string }[] };
  }, [grid.length, planned, live, saved.pos, media]);

  // ---- Pan and zoom ----
  const viewport = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ x: 32, y: 32, k: 0.6 });
  const fitTo = useCallback((b: Box, max = 1.5) => {
    const el = viewport.current;
    if (!el) return;
    const W = el.clientWidth, H = el.clientHeight, m = 48;
    const k = Math.max(0.05, Math.min(max, (W - 2 * m) / b.w, (H - 2 * m) / b.h));
    setView({ k, x: (W - b.w * k) / 2 - b.x * k, y: (H - b.h * k) / 2 - b.y * k });
  }, []);
  const fitAll = useCallback(() => {
    const all = Object.values(frames.boxes);
    const x = Math.min(...all.map((b) => b.x)), y = Math.min(0, ...all.map((b) => b.y)), r = Math.max(...all.map((b) => b.x + b.w)), btm = Math.max(...all.map((b) => b.y + b.h));
    fitTo({ x, y, w: r - x, h: btm - y }, 1);
  }, [frames, fitTo]);
  const first = useRef(true);
  useEffect(() => { if (loaded && first.current) { first.current = false; fitTo(frames.boxes.grid, 1); } }, [loaded, frames, fitTo]);

  const zoomAt = useCallback((factor: number, cx?: number, cy?: number) => {
    const el = viewport.current;
    setView((v) => {
      const k = Math.max(0.05, Math.min(4, v.k * factor));
      const px = cx ?? (el ? el.clientWidth / 2 : 0), py = cy ?? (el ? el.clientHeight / 2 : 0);
      return { k, x: px - ((px - v.x) * k) / v.k, y: py - ((py - v.y) * k) / v.k };
    });
  }, []);
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      // Pinch arrives as Ctrl + small steps; a mouse wheel notch is capped so it zooms gently.
      if (e.ctrlKey || e.metaKey) zoomAt(Math.exp(-Math.max(-40, Math.min(40, e.deltaMode ? e.deltaY * 16 : e.deltaY)) * 0.01), e.clientX - r.left, e.clientY - r.top);
      else setView((v) => ({ ...v, x: v.x - (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX), y: v.y - (e.shiftKey && !e.deltaX ? 0 : e.deltaY) }));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt]);

  // Space held: drag anywhere pans, as in Figma.
  const [space, setSpace] = useState(false);
  useEffect(() => {
    const typing = (e: KeyboardEvent) => e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
    const down = (e: KeyboardEvent) => {
      if (typing(e)) return;
      if (e.code === "Space") { setSpace(true); e.preventDefault(); }
      else if ((e.key === "=" || e.key === "+") && !e.metaKey && !e.ctrlKey) zoomAt(1.2);
      else if (e.key === "-" && !e.metaKey && !e.ctrlKey) zoomAt(1 / 1.2);
      else if (e.key === "1" && e.shiftKey) fitAll();
      else if (e.key === "0" && !e.metaKey && !e.ctrlKey) setView((v) => ({ ...v, k: 1 }));
    };
    const up = (e: KeyboardEvent) => { if (e.code === "Space") setSpace(false); };
    window.addEventListener("keydown", down); window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  }, [zoomAt, fitAll]);

  const drag = useRef<{ kind: "pan" | "frame"; key?: string; sx: number; sy: number; ox: number; oy: number; moved: boolean } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    const target = e.target as HTMLElement;
    const handle = target.closest<HTMLElement>("[data-frame-handle]");
    const interactive = target.closest("button, a, input, select, label, [draggable=true]");
    if (e.button === 1 || space || (!handle && !interactive && !target.closest("[data-frame]"))) {
      drag.current = { kind: "pan", sx: e.clientX, sy: e.clientY, ox: view.x, oy: view.y, moved: false };
    } else if (handle && !interactive) {
      const key = handle.dataset.frameHandle!, b = frames.boxes[key];
      drag.current = { kind: "frame", key, sx: e.clientX, sy: e.clientY, ox: b.x, oy: b.y, moved: false };
    } else return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    e.preventDefault();
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.sx, dy = e.clientY - d.sy;
    if (Math.abs(dx) + Math.abs(dy) > 2) d.moved = true;
    if (d.kind === "pan") setView((v) => ({ ...v, x: d.ox + dx, y: d.oy + dy }));
    else if (d.key) { const key = d.key; setSaved((s) => ({ ...s, pos: { ...s.pos, [key]: { x: Math.round(d.ox + dx / view.k), y: Math.round(d.oy + dy / view.k) } } })); }
  };
  const onPointerUp = () => { drag.current = null; };

  const focus = (key: string) => { const b = frames.boxes[key]; if (b) fitTo(b, 1.4); };
  const [dragging, setDragging] = useState<string | null>(null);
  const tileH = saved.tile === "1:1" ? TILE_W : TILE_H;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <div className="flex items-center gap-1" role="group" aria-label="Zoom">
          <button type="button" className="btn min-h-9 px-3" onClick={() => zoomAt(1 / 1.25)} aria-label="Zoom out">−</button>
          <button type="button" className="btn min-h-9 w-16 px-2 tabular-nums" onClick={() => setView((v) => ({ ...v, k: 1 }))} title="Back to 100% (0)">{Math.round(view.k * 100)}%</button>
          <button type="button" className="btn min-h-9 px-3" onClick={() => zoomAt(1.25)} aria-label="Zoom in">+</button>
        </div>
        <button type="button" className="btn min-h-9" onClick={fitAll} title="Shift + 1">Show everything</button>
        <button type="button" className="btn min-h-9" onClick={() => focus("grid")}>Profile grid</button>
        <button type="button" className="btn-quiet min-h-9" onClick={() => patch({ pos: {} })} disabled={!Object.keys(saved.pos).length}>Tidy up</button>
        <span className="mx-1 h-6 w-px bg-line" aria-hidden="true" />
        <label className="flex items-center gap-2 text-muted"><input type="checkbox" checked={saved.showPlanned} onChange={(e) => patch({ showPlanned: e.target.checked })} /> Planned posts in the grid</label>
        <label className="flex items-center gap-2 text-muted"><input type="checkbox" checked={saved.showSetAside} onChange={(e) => patch({ showSetAside: e.target.checked })} /> Include set-aside</label>
        <label className="flex items-center gap-2 text-muted">Tiles
          <select className="field min-h-9 w-auto text-sm" value={saved.tile} onChange={(e) => patch({ tile: e.target.value as Saved["tile"] })}>
            <option value="3:4">3:4 (Instagram today)</option><option value="1:1">Square (older grid)</option>
          </select>
        </label>
        <Link href={`/projects/${projectId}/ticker`} className="btn-quiet ml-auto min-h-9">Back to the Ticker</Link>
      </div>
      {mediaNote && <p className="text-xs text-warn">{mediaNote}</p>}

      <div ref={viewport} tabIndex={0} aria-label="Grid workshop canvas. Drag to move around; Ctrl and scroll, or pinch, to zoom."
        className={`relative h-[calc(100dvh-15rem)] min-h-[520px] touch-none select-none overflow-hidden border border-line-strong bg-ink ${space || drag.current?.kind === "pan" ? "cursor-grabbing" : "cursor-grab"}`}
        style={{ backgroundImage: "radial-gradient(var(--color-line) 1px, transparent 1px)", backgroundSize: `${24 * view.k}px ${24 * view.k}px`, backgroundPosition: `${view.x}px ${view.y}px` }}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
        <div className="absolute left-0 top-0 origin-top-left" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}>
          {frames.sections.map((s) => <p key={s.label} className="eyebrow absolute whitespace-nowrap text-[15px]" style={{ left: s.x, top: 12 }}>{s.label}</p>)}

          {/* The profile, as a visitor sees it. */}
          <section data-frame="grid" className="absolute flex flex-col border border-line-strong bg-panel shadow-2xl" style={{ left: frames.boxes.grid.x, top: frames.boxes.grid.y, width: frames.boxes.grid.w }} aria-label="Instagram profile grid preview">
            <div data-frame-handle="grid" className="flex cursor-move flex-col gap-3 px-6 pb-4 pt-5" style={{ height: GRID_HEAD }}>
              <div className="flex items-center gap-4">
                <span className="flex size-16 shrink-0 items-center justify-center rounded-full border-2 border-line-strong bg-panel-3 display text-2xl">{(username || "?").slice(0, 1).toUpperCase()}</span>
                <div className="min-w-0">
                  <p className="truncate text-lg font-semibold">{username ? `@${username}` : "Your profile"}</p>
                  <p className="text-sm text-muted"><strong className="text-text">{live.length}</strong> on Instagram{saved.showPlanned && planned.length ? <> · <strong className="text-text">{planned.length}</strong> planned</> : null}</p>
                </div>
              </div>
              <p className="text-xs text-muted">Newest at the top left. Drag a planned post to change its place; click any post to open its frame.</p>
            </div>
            <ol className="grid grid-cols-3 border-t border-line px-6 pb-6 pt-1" style={{ gap: GAP }}>
              {grid.map((it, i) => {
                const pid = it.source === "studio" && !it.live ? it.postId : null;
                const plannedIdx = pid ? plan.indexOf(pid) : -1;
                const canMove = plannedIdx >= 0;
                return (
                  <li key={it.key} style={{ height: tileH }} className={`group relative overflow-hidden bg-panel-3 ${dragging === it.key ? "opacity-40" : ""}`}
                    draggable={canMove}
                    onDragStart={(e) => { if (!canMove) return; setDragging(it.key); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", it.key); }}
                    onDragEnd={() => setDragging(null)}
                    onDragOver={(e) => { if (dragging && canMove) e.preventDefault(); }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const from = grid.find((g) => g.key === e.dataTransfer.getData("text/plain"));
                      if (from?.source === "studio" && canMove) move(from.postId, plannedIdx);
                      setDragging(null);
                    }}>
                    <button type="button" className="block size-full" onClick={() => focus(it.key)} aria-label={`Post ${i + 1}: open its frame`}>
                      <Cover item={it} post={it.source === "studio" ? byId.get(it.postId) : undefined} theme={theme} />
                    </button>
                    <span className="pointer-events-none absolute right-1.5 top-1.5 drop-shadow" aria-hidden="true"><StackGlyph /></span>
                    {it.source === "studio" && !it.live && <StatusBadge post={byId.get(it.postId)} />}
                    {canMove && (
                      <span className="absolute inset-x-1 bottom-1 hidden justify-between group-hover:flex group-focus-within:flex">
                        <button type="button" className="btn min-h-7 bg-panel px-2 text-xs" disabled={plannedIdx === 0} onClick={() => pid && move(pid, plannedIdx - 1)} aria-label="Move earlier in the grid">◀</button>
                        <button type="button" className="btn min-h-7 bg-panel px-2 text-xs" disabled={plannedIdx === plan.length - 1} onClick={() => pid && move(pid, plannedIdx + 1)} aria-label="Move later in the grid">▶</button>
                      </span>
                    )}
                  </li>
                );
              })}
              {!grid.length && <li className="col-span-3 p-6 text-sm text-muted">No posts yet. Draft one on the Ticker.</li>}
            </ol>
          </section>

          {[...planned, ...live].map((it) => {
            const b = frames.boxes[it.key];
            if (!b) return null;
            const post = it.source === "studio" ? byId.get(it.postId) : it.postId ? byId.get(it.postId) : undefined;
            const title = post ? titles[post.series_id] ?? post.reading.series.label : "Instagram post";
            return <Unit key={it.key} item={it} box={b} post={post} title={title} theme={theme} publish={post ? published[post.id] ?? null : null}
              placeInGrid={grid.indexOf(it)} />;
          })}
        </div>
        <p className="pointer-events-none absolute bottom-2 left-3 text-[11px] text-muted">Drag to move · Ctrl + scroll or pinch to zoom · Space + drag anywhere · drag a frame by its title</p>
      </div>
    </div>
  );
}

function StackGlyph() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2"><rect x="7" y="3" width="14" height="14" rx="2" /><path d="M3 7v12a2 2 0 0 0 2 2h12" /></svg>;
}

function StatusBadge({ post }: { post: TickerPostRow | undefined }) {
  if (!post) return null;
  const [text, cls] = post.status === "approved" ? ["Approved", "bg-ok text-ink"] : post.status === "rejected" ? ["Set aside", "bg-panel-3 text-muted"] : ["Draft", "bg-warn text-ink"];
  return <span className={`badge pointer-events-none absolute left-1.5 top-1.5 text-[10px] font-semibold ${cls}`}>{text}</span>;
}

function Cover({ item, post, theme }: { item: GridItem; post: TickerPostRow | undefined; theme: TickerTheme }) {
  const urls = useSlides(item.source === "studio" ? post : undefined, theme);
  const src = item.source === "instagram" ? item.media.images[0] : urls?.[0];
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} alt="" draggable={false} referrerPolicy="no-referrer" className="size-full object-cover" /> : <span className="flex size-full items-center justify-center text-xs text-muted">…</span>;
}

function Unit({ item, box, post, title, theme, publish, placeInGrid }: {
  item: GridItem; box: Box; post: TickerPostRow | undefined; title: string; theme: TickerTheme; publish: TickerPublish | null; placeInGrid: number;
}) {
  const urls = useSlides(item.source === "studio" ? post : undefined, theme);
  const images = item.source === "instagram" ? item.media.images : urls ?? [];
  const n = item.source === "instagram" ? Math.max(1, item.media.images.length) : TICKER_ROLES.length;
  const caption = item.source === "instagram" ? item.media.caption : post?.notes.caption ?? "";
  const when = item.source === "instagram" ? item.media.timestamp : publish?.posted_at ?? post?.created_at ?? null;
  const link = item.source === "instagram" ? item.media.permalink : publish?.permalink ?? null;
  const state = item.source === "instagram" || (item.source === "studio" && item.live) ? "On Instagram" : post?.status === "approved" ? "Approved" : post?.status === "rejected" ? "Set aside" : "Draft";
  return (
    <article data-frame={item.key} className="absolute flex flex-col border border-line-strong bg-panel shadow-xl" style={{ left: box.x, top: box.y, width: box.w, height: box.h }} aria-label={title}>
      <header data-frame-handle={item.key} className="flex cursor-move items-center gap-3 border-b border-line px-4" style={{ height: UNIT_HEAD }}>
        <span className={`badge text-[10px] font-semibold ${state === "On Instagram" ? "bg-accent text-ink" : state === "Approved" ? "bg-ok text-ink" : state === "Draft" ? "bg-warn text-ink" : "bg-panel-3 text-muted"}`}>{state}</span>
        <p className="min-w-0 flex-1 truncate text-sm font-medium">{title}</p>
        {placeInGrid >= 0 && <span className="text-xs text-muted">#{placeInGrid + 1} in grid</span>}
        {when && <span className="text-xs text-muted">{new Date(when).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</span>}
      </header>
      <ol className="flex" style={{ gap: SLIDE_GAP, padding: `${UNIT_PAD / 2}px ${UNIT_PAD}px` }}>
        {Array.from({ length: n }, (_, i) => (
          <li key={i} className="relative shrink-0 overflow-hidden bg-panel-3" style={{ width: SLIDE_PX_W, height: SLIDE_PX_H }}>
            {images[i]
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={images[i]} alt={`Slide ${i + 1}`} draggable={false} referrerPolicy="no-referrer" loading="lazy" className="size-full object-contain" />
              : <span className="flex size-full items-center justify-center text-xs text-muted">{item.source === "instagram" ? "No image" : "Drawing…"}</span>}
            <span className="absolute bottom-1 right-1.5 text-[10px] text-white/80 drop-shadow">{i + 1}/{n}</span>
          </li>
        ))}
      </ol>
      <footer className="flex min-h-0 flex-1 gap-3 border-t border-line px-4 py-2 text-xs">
        <p className="line-clamp-4 min-w-0 flex-1 whitespace-pre-line text-soft">{caption || <span className="text-muted">No caption.</span>}</p>
        {link && <a href={link} target="_blank" rel="noreferrer" className="shrink-0 self-start text-accent underline">Open on Instagram</a>}
      </footer>
    </article>
  );
}
