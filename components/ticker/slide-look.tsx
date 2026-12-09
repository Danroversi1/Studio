"use client";
// Pick one slide of the treatment as the Ticker's look. The slide is shown live from Google;
// when she chooses it, Studio fetches that slide's picture, reads its main colors in this
// browser (plain arithmetic, no AI) and keeps only the colors and which slide it was.
import { useEffect, useState } from "react";
import { saveTreatmentSlides } from "@/app/projects/[projectId]/thumb-actions";
import { SlidesApiOffError, googleConfig, treatmentSlideImageUrl, treatmentSlides } from "@/lib/google/client";
import { suggestPalette } from "@/lib/look/palette";
import type { SlideInfo } from "@/lib/slide-match";
import { SLIDE_ASPECT, slideEmbedUrl } from "@/lib/thumb";
import { slidePalette, type SlideLook } from "@/lib/ticker/look";

const labelOf = (t?: string) => (t ?? "").split("\n").slice(0, 2).join(" ").replace(/\s+/g, " ").trim();
const LOOK = /\b(look|mood|style|tone|colou?rs?|palette|lighting|visual|aesthetic)\b/i;
const SHARE = "In Google Slides, share the deck as “Anyone with the link can view”, then try again.";

/** The main colors of a picture, largest area first. */
async function colorsOf(blob: Blob): Promise<string[]> {
  const bmp = await createImageBitmap(blob);
  const w = 240, h = Math.max(1, Math.round((240 * bmp.height) / Math.max(1, bmp.width)));
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("This browser couldn't read the picture.");
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  return suggestPalette(ctx.getImageData(0, 0, w, h).data, 6);
}

export function SlideLookPicker({ projectId, fileId, slides, current, pending, onPick }: {
  projectId: string; fileId: string; slides: SlideInfo[] | null; current: SlideLook | null; pending: boolean;
  onPick: (look: SlideLook) => void;
}) {
  const same = current?.file_id === fileId ? current : null;
  const [deck, setDeck] = useState<SlideInfo[] | null>(slides?.length ? slides : null);
  const [slide, setSlide] = useState(() => {
    if (same) return (slides?.findIndex((d) => d.id === same.slide_id) ?? -1) + 1 || same.slide;
    return (slides?.findIndex((d) => LOOK.test(labelOf(d.text))) ?? -1) + 1 || 1;
  });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function fetchDeck(): Promise<SlideInfo[] | null> {
    try {
      const r = await fetch(`/api/projects/${projectId}/treatment-slides?file=${encodeURIComponent(fileId)}`, { cache: "no-store" });
      const j = (await r.json()) as { slides: SlideInfo[] | null };
      return j.slides?.length ? j.slides : null;
    } catch { return null; }
  }
  // Re-read the deck when the picker opens, so new or moved slides show up.
  useEffect(() => {
    let live = true;
    fetchDeck().then((list) => { if (live && list) setDeck(list); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const count = deck?.length ?? null;
  const go = (n: number) => { setMsg(null); setSlide(Math.max(1, Math.min(count ?? 500, n))); };
  const lookSlides = (deck ?? []).map((d, i) => (LOOK.test(labelOf(d.text)) ? i + 1 : 0)).filter(Boolean).slice(0, 8);
  const slideId = deck?.[slide - 1]?.id ?? null;

  async function use() {
    setMsg(null); setBusy(true);
    try {
      const cfg = googleConfig();
      // The slide's permanent ID: from the list already read, else from Google.
      let list = deck ?? (await fetchDeck());
      if (!list && cfg) {
        list = await treatmentSlides(cfg, fileId);
        void saveTreatmentSlides({ projectId, fileId, slides: list }).catch(() => {});
      }
      if (list) setDeck(list);
      const id = list?.[slide - 1]?.id;
      if (!id) throw new Error(list ? `The treatment has ${list.length} slides. Choose one of them.` : `Studio couldn't read the treatment's slides. ${SHARE}`);
      const base = `/api/projects/${projectId}/treatment-slide-image?file=${encodeURIComponent(fileId)}`;
      let res = await fetch(`${base}&slide=${encodeURIComponent(id)}`, { cache: "no-store" });
      if (!res.ok && cfg) {
        // A private deck: ask Google for the slide's picture with her own permission.
        const src = await treatmentSlideImageUrl(cfg, fileId, id);
        res = await fetch(`${base}&src=${encodeURIComponent(src)}`, { cache: "no-store" });
      }
      if (!res.ok) throw new Error(`Studio couldn't get that slide's picture from Google. ${SHARE}`);
      const palette = slidePalette(await colorsOf(await res.blob()));
      if (palette.length < 2) throw new Error("That slide is a single flat color, so there's no look to take from it. Choose a slide with a picture or a colored layout.");
      onPick({ file_id: fileId, slide, slide_id: id, palette });
    } catch (e) {
      setMsg(e instanceof SlidesApiOffError ? `Studio can't open a private deck's slides yet (the Google Slides API is off for STUDIO). ${SHARE}`
        : e instanceof Error ? e.message : "That didn't work. Try again.");
    } finally { setBusy(false); }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <button type="button" className="btn min-h-9 px-3 text-xs" onClick={() => go(slide - 1)} disabled={slide <= 1} aria-label="Previous slide">←</button>
        <span>Slide <b>{slide}</b>{count ? ` of ${count}` : ""}</span>
        <button type="button" className="btn min-h-9 px-3 text-xs" onClick={() => go(slide + 1)} disabled={!!count && slide >= count} aria-label="Next slide">→</button>
        {deck?.[slide - 1] && labelOf(deck[slide - 1].text) && <span className="truncate text-xs text-muted">{labelOf(deck[slide - 1].text).slice(0, 80)}</span>}
      </div>
      {lookSlides.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted">Look slides:</span>
          {lookSlides.map((n) => (
            <button key={n} type="button" onClick={() => go(n)} aria-pressed={n === slide} className={`btn min-h-8 px-2 text-xs ${n === slide ? "border-brand" : ""}`}>
              {n} · {labelOf(deck?.[n - 1]?.text).slice(0, 34)}
            </button>
          ))}
        </div>
      )}
      <div className="relative w-full max-w-2xl overflow-hidden border border-line bg-black" style={{ aspectRatio: String(SLIDE_ASPECT) }}>
        <iframe key={slideId ?? slide} title={`Treatment slide ${slide}`} src={slideEmbedUrl(fileId, slide, slideId)} tabIndex={-1}
          className="pointer-events-none absolute inset-0 size-full border-0" />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn-primary min-h-9" onClick={use} disabled={busy || pending}>{busy ? "Reading the slide’s colors…" : `Use slide ${slide} as the look`}</button>
        {same && <span className="text-xs text-muted">Now: slide {same.slide}</span>}
      </div>
      {msg && <p role="alert" className="text-sm text-danger">{msg}</p>}
      <p className="text-xs text-muted">Studio reads the slide’s main colors (the one that covers the most becomes the ground) and keeps only those colors and which slide it was. No copy of the slide is saved, and no AI is used.</p>
    </div>
  );
}
