// Draws a ticker post's four slides as images (1080 × 1350, Instagram's 4:5 portrait) on a
// canvas. Runs in the browser only; no model, no network. The words come from the post's
// slides as approved; the colors and layout come from the film's look (lib/ticker/look.ts).
import type { TickerTheme } from "./look";

export const SLIDE_W = 1080, SLIDE_H = 1350;
const M = 88;
const DISPLAY = `"Instrument Serif", Georgia, "Times New Roman", serif`;
const SANS = `"DM Sans", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`;
export const SLIDE_FONTS = [`400 100px "Instrument Serif"`, `400 40px "DM Sans"`, `600 40px "DM Sans"`];

export interface SlideData {
  feed: string; source: string; day: string; change: number | null; spark: number[];
  /** The four slides' text, as saved (number, context, meaning, follow). */
  texts: string[];
}
type Ctx = CanvasRenderingContext2D;

/** Break text into lines that fit a width (pure given a measure function; unit-tested). */
export function wrapLines(measure: (s: string) => number, text: string, maxWidth: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (line && measure(next) > maxWidth) { out.push(line); line = word; } else line = next;
    }
    out.push(line);
  }
  return out;
}

/** The largest size at which every line fits the width, in at most maxLines (a number, or lines allowed at that size). */
export function fitSize(measureAt: (size: number) => (s: string) => number, text: string, maxWidth: number, maxLines: number | ((size: number) => number), sizes: number[]): { size: number; lines: string[] } {
  const allowed = (size: number) => (typeof maxLines === "number" ? maxLines : maxLines(size));
  for (const size of sizes) {
    const m = measureAt(size), lines = wrapLines(m, text, maxWidth);
    if (lines.length <= allowed(size) && lines.every((l) => m(l) <= maxWidth)) return { size, lines };
  }
  const size = sizes[sizes.length - 1];
  return { size, lines: wrapLines(measureAt(size), text, maxWidth).slice(0, Math.max(1, allowed(size))) };
}

const measureAt = (ctx: Ctx, family: string, weight = 400) => (size: number) => (s: string) => { ctx.font = `${weight} ${size}px ${family}`; return ctx.measureText(s).width; };
function text(ctx: Ctx, s: string, x: number, y: number, o: { size: number; color: string; family?: string; weight?: number; align?: CanvasTextAlign; spacing?: number }) {
  ctx.font = `${o.weight ?? 400} ${o.size}px ${o.family ?? SANS}`;
  ctx.fillStyle = o.color; ctx.textAlign = o.align ?? "left"; ctx.textBaseline = "alphabetic";
  (ctx as Ctx & { letterSpacing?: string }).letterSpacing = `${o.spacing ?? 0}px`;
  ctx.fillText(s, x, y);
  (ctx as Ctx & { letterSpacing?: string }).letterSpacing = "0px";
}
function rule(ctx: Ctx, y: number, color: string) { ctx.fillStyle = color; ctx.fillRect(M, y, SLIDE_W - 2 * M, 2); }

function spark(ctx: Ctx, values: number[], box: { x: number; y: number; w: number; h: number }, color: string, t: TickerTheme) {
  if (values.length < 2) return;
  const lo = Math.min(...values), hi = Math.max(...values), span = hi - lo || 1;
  const pt = (v: number, i: number): [number, number] => [box.x + (i / (values.length - 1)) * box.w, box.y + box.h - ((v - lo) / span) * box.h];
  ctx.beginPath();
  values.forEach((v, i) => { const [x, y] = pt(v, i); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
  ctx.strokeStyle = color; ctx.lineWidth = 6; ctx.lineJoin = "round"; ctx.lineCap = "round"; ctx.stroke();
  const [ex, ey] = pt(values[values.length - 1], values.length - 1);
  ctx.beginPath(); ctx.arc(ex, ey, 13, 0, Math.PI * 2); ctx.fillStyle = t.bg; ctx.fill();
  ctx.beginPath(); ctx.arc(ex, ey, 9, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill();
}

function frame(ctx: Ctx, i: number, d: SlideData, t: TickerTheme) {
  ctx.fillStyle = t.bg; ctx.fillRect(0, 0, SLIDE_W, SLIDE_H);
  if (t.layout === "editorial") rule(ctx, M - 26, t.ink);
  text(ctx, (d.feed || d.source).toUpperCase(), M, M + 26, { size: 26, color: t.accent, weight: 600, spacing: 3 });
  text(ctx, d.day, SLIDE_W - M, M + 26, { size: 26, color: t.soft, align: "right" });
  rule(ctx, SLIDE_H - M - 44, t.line);
  text(ctx, `Source: ${d.source}`, M, SLIDE_H - M, { size: 26, color: t.soft });
  text(ctx, `${i + 1} / 4`, SLIDE_W - M, SLIDE_H - M, { size: 26, color: t.soft, align: "right" });
}

/** Draw slide i (0–3) in 1080 × 1350 units. Scale the context first for a smaller preview. */
export function drawSlide(ctx: Ctx, i: number, d: SlideData, t: TickerTheme) {
  const W = SLIDE_W - 2 * M;
  const move = d.change == null || d.change === 0 ? t.soft : d.change > 0 ? t.up : t.down;
  const ed = t.layout === "editorial";
  const cx = ed ? M : SLIDE_W / 2, align: CanvasTextAlign = ed ? "left" : "center";
  frame(ctx, i, d, t);
  const body = (d.texts[i] ?? "").trim();

  if (i === 0) {
    const [figure = "", label = "", moved = ""] = body.split("\n").map((s) => s.trim());
    const f = fitSize(measureAt(ctx, DISPLAY), figure, W, 1, ed ? [300, 260, 220, 180, 150, 120, 96] : [400, 340, 290, 240, 200, 160, 130, 104]);
    const fy = ed ? 470 : 560;
    text(ctx, f.lines[0] ?? figure, cx, fy, { size: f.size, color: t.ink, family: DISPLAY, align });
    const l = fitSize(measureAt(ctx, SANS), label, W, 4, [44, 40, 36, 32]);
    l.lines.forEach((ln, k) => text(ctx, ln, cx, fy + 96 + k * l.size * 1.3, { size: l.size, color: t.ink, align }));
    if (ed) rule(ctx, 900, t.line);
    spark(ctx, d.spark, { x: M + 10, y: 930, w: W - 20, h: 170 }, move, t);
    if (moved) text(ctx, moved, cx, 1182, { size: 38, color: move, weight: 600, align });
    return;
  }
  if (i === 1) {
    text(ctx, "Where it's been", M, 300, { size: 92, color: t.ink, family: DISPLAY });
    spark(ctx, d.spark, { x: M + 10, y: 370, w: W - 20, h: 200 }, move, t);
    let y = 690;
    const lines = body.split("\n").filter((s) => s.trim());
    lines.forEach((para, k) => {
      const last = k === lines.length - 1;
      const size = last ? 32 : 40;
      for (const ln of wrapLines(measureAt(ctx, SANS)(size), para, W)) { if (y < SLIDE_H - M - 70) text(ctx, ln, M, y, { size, color: last ? t.soft : t.ink }); y += size * 1.32; }
      y += last ? 0 : 18;
    });
    return;
  }
  if (i === 2) {
    text(ctx, "WHAT IT COULD MEAN", M, 250, { size: 26, color: t.accent, weight: 600, spacing: 3 });
    // Sized so the whole text fits the slide (the checks cap it at 460 characters).
    const m = fitSize(measureAt(ctx, DISPLAY), body, W, (size) => Math.floor(880 / (size * 1.14)), [96, 84, 74, 66, 58, 52, 46, 40, 36, 32]);
    m.lines.forEach((ln, k) => text(ctx, ln, M, 250 + 110 + k * m.size * 1.14, { size: m.size, color: t.ink, family: DISPLAY }));
    return;
  }
  const f = fitSize(measureAt(ctx, DISPLAY), body, W, 6, [130, 112, 96, 84, 72, 62]);
  const h = f.lines.length * f.size * 1.08;
  f.lines.forEach((ln, k) => text(ctx, ln, cx, (SLIDE_H - h) / 2 + f.size * 0.82 + k * f.size * 1.08, { size: f.size, color: t.ink, family: DISPLAY, align }));
  if (d.feed) text(ctx, d.feed, cx, SLIDE_H - M - 110, { size: 44, color: t.accent, weight: 600, align });
}
