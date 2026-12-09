// The Ticker's look: the colors and layout of the slide images, taken from the film's default
// Look & Feel direction on the Treatment page. Pure (unit-tested): no model, no network.
//
// A palette color's label assigns it a job when it says so ("background", "text", "accent",
// "up", "down"). Unlabelled colors are assigned by rule: the pair with the strongest contrast
// becomes ground and type, the most vivid remaining color the accent, a cool vivid color
// "up" and a warm one "down". Type must stay readable: if the palette can't give 4.5:1
// against the ground, type falls back to near-white or near-black (and a mid-tone ground is
// deepened or lightened until that type is readable). Direction is never
// carried by color alone (the slide also says "Up" or "Down").
export interface LookInput { name: string; intention: string; notes: string; palette: { hex: string; label?: string }[] }
export type TickerLayout = "poster" | "editorial";
export interface TickerTheme {
  bg: string; ink: string; soft: string; line: string; accent: string; up: string; down: string;
  layout: TickerLayout; /** The direction or treatment slide it came from (null = Studio's own look). */ from: string | null; /** How each choice was made, for the desk. */ how: string[];
  /** Where the look came from: a treatment slide she picked, or a Look & Feel direction. */ source?: "slide" | "direction";
}

/** One slide of the treatment, picked as the ticker's look, and the colors read from it. */
export interface SlideLook { file_id: string; slide: number; slide_id: string | null; palette: { hex: string; label?: string }[] }

/** A saved slide look, or null when it isn't one (or has under two colors). */
export function cleanSlideLook(raw: unknown): SlideLook | null {
  const r = raw as Partial<SlideLook> | null;
  if (!r || typeof r !== "object" || typeof r.file_id !== "string" || !/^[A-Za-z0-9_-]{10,200}$/.test(r.file_id)) return null;
  const slide = Number(r.slide);
  if (!Number.isInteger(slide) || slide < 1 || slide > 999) return null;
  const palette = (Array.isArray(r.palette) ? r.palette : []).filter((c): c is { hex: string; label?: string } => !!c && typeof c.hex === "string" && /^#[0-9a-f]{6}$/i.test(c.hex))
    .map((c) => (typeof c.label === "string" && c.label ? { hex: c.hex.toLowerCase(), label: c.label.slice(0, 40) } : { hex: c.hex.toLowerCase() }));
  if (palette.length < 2) return null;
  return { file_id: r.file_id, slide, slide_id: typeof r.slide_id === "string" && /^[A-Za-z0-9_.-]{1,100}$/.test(r.slide_id) ? r.slide_id : null, palette: palette.slice(0, 12) };
}

/** The colors read from a slide, largest area first, as a palette: the color that covers the
 *  most of the slide is its ground, so the ticker's slides sit on the same ground. */
export function slidePalette(hexes: string[]): { hex: string; label?: string }[] {
  const seen = [...new Set(hexes.filter((h) => /^#[0-9a-f]{6}$/i.test(h)).map((h) => h.toLowerCase()))].slice(0, 12);
  return seen.map((hex, i) => (i === 0 ? { hex, label: "background" } : { hex }));
}

/** The slide look as the input the theme is built from. */
export const slideLookInput = (l: SlideLook): LookInput => ({ name: `Treatment slide ${l.slide}`, intention: "", notes: "", palette: l.palette });

export const STUDIO_THEME: TickerTheme = { bg: "#0b0d0b", ink: "#e9ebe6", soft: "#979b91", line: "#2a2e29", accent: "#b8c7b0", up: "#8fc29a", down: "#e07a4f", layout: "poster", from: null, how: [] };

const rgb = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
const hex = (c: number[]) => `#${c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("")}`;
export const mix = (a: string, b: string, t: number) => { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * t)); };
export function luminance(h: string): number {
  const [r, g, b] = rgb(h).map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export const contrast = (a: string, b: string) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
/** Hue in degrees and saturation 0–1 (HSL). */
export function hueSat(h: string): { hue: number; sat: number } {
  const [r, g, b] = rgb(h).map((v) => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
  if (d === 0) return { hue: 0, sat: 0 };
  const hue = max === r ? ((g - b) / d + (g < b ? 6 : 0)) * 60 : max === g ? ((b - r) / d + 2) * 60 : ((r - g) / d + 4) * 60;
  return { hue, sat: d / (1 - Math.abs(2 * l - 1)) };
}

const JOBS: [keyof Pick<TickerTheme, "bg" | "ink" | "accent" | "up" | "down">, RegExp][] = [
  ["bg", /\b(background|ground|bg|paper|canvas|base)\b/i], ["ink", /\b(text|type|ink|foreground|copy)\b/i], ["accent", /\b(accent|highlight|brand|pop)\b/i],
  ["up", /\b(up|rise|rising|gain|positive)\b/i], ["down", /\b(down|fall|falling|drop|negative)\b/i],
];
const LIGHT = /\b(light|paper|white|bright|daylight|airy|pale|print|newsprint)\b/i;
const EDITORIAL = /\b(editorial|newspaper|newsprint|magazine|dense|grid|report|data-?rich|financial|terminal|swiss)\b/i;
const POSTER = /\b(poster|bold|minimal|minimalist|huge|big|simple|quiet|spare|one number)\b/i;

export function layoutFor(intention: string, notes = ""): TickerLayout {
  const t = `${intention} ${notes}`;
  return EDITORIAL.test(t) && !POSTER.test(intention) ? "editorial" : "poster";
}

/** The slide theme for a film: from its look direction, or Studio's own when there is none (or it has under two colors). */
export function tickerTheme(look: LookInput | null): TickerTheme {
  const colors = [...new Map((look?.palette ?? []).filter((c) => /^#[0-9a-f]{6}$/i.test(c.hex)).map((c) => [c.hex.toLowerCase(), { hex: c.hex.toLowerCase(), label: c.label ?? "" }])).values()];
  if (!look) return STUDIO_THEME;
  const layout = layoutFor(look.intention, look.notes);
  if (colors.length < 2) return { ...STUDIO_THEME, layout, from: look.name, how: [`“${look.name}” has ${colors.length ? "one color" : "no palette"} yet, so the colors are Studio's own. Its intention sets the layout (${layout}).`] };
  const how: string[] = [];
  const got: Partial<Record<"bg" | "ink" | "accent" | "up" | "down", string>> = {};
  for (const [job, re] of JOBS) { const c = colors.find((x) => re.test(x.label) && !Object.values(got).includes(x.hex)); if (c) { got[job] = c.hex; how.push(`${job === "bg" ? "Ground" : job === "ink" ? "Type" : job[0].toUpperCase() + job.slice(1)}: ${c.hex}, labelled “${c.label}”.`); } }
  const free = () => colors.map((c) => c.hex).filter((h) => !Object.values(got).includes(h));

  if (!got.bg) {
    // The strongest-contrast pair; the darker one is the ground unless the direction asks for a light look.
    const all = colors.map((c) => c.hex);
    let best: [string, string] = [all[0], all[1]];
    for (const a of all) for (const b of all) if (a !== b && contrast(a, b) > contrast(best[0], best[1])) best = [a, b];
    const [dark, lightC] = luminance(best[0]) <= luminance(best[1]) ? best : [best[1], best[0]];
    const wantLight = LIGHT.test(`${look.intention} ${look.notes}`);
    const pick = got.ink ? free().sort((a, b) => contrast(b, got.ink!) - contrast(a, got.ink!))[0] : wantLight ? lightC : dark;
    got.bg = pick ?? dark;
    how.push(`Ground: ${got.bg} (${wantLight ? "the lightest of the strongest pair; the direction asks for a light look" : "the darkest of the strongest pair"}).`);
  }
  if (!got.ink) {
    const cand = free().sort((a, b) => contrast(b, got.bg!) - contrast(a, got.bg!))[0];
    if (cand && contrast(cand, got.bg) >= 4.5) { got.ink = cand; how.push(`Type: ${cand} (${contrast(cand, got.bg).toFixed(1)}:1 on the ground).`); }
  }
  if (!got.ink || contrast(got.ink, got.bg) < 4.5) {
    const fallback = contrast("#f4f3ee", got.bg) >= contrast("#141414", got.bg) ? "#f4f3ee" : "#141414";
    how.push(`Type: ${fallback}. ${got.ink ? `${got.ink} is too faint on the ground (${contrast(got.ink, got.bg).toFixed(1)}:1; 4.5:1 is the minimum)` : "No palette color is readable on the ground"}.`);
    got.ink = fallback;
    // A mid-tone ground can't carry readable type in any color: deepen (or lighten) it until it can.
    const original = got.bg;
    for (let i = 0; i < 12 && contrast(got.ink, got.bg) < 4.5; i++) got.bg = mix(got.bg, luminance(fallback) > 0.5 ? "#000000" : "#ffffff", 0.12);
    if (got.bg !== original) how.push(`Ground: ${original} is a mid-tone no type can be read on, so it was ${luminance(fallback) > 0.5 ? "deepened" : "lightened"} to ${got.bg}.`);
  }
  const bg = got.bg, ink = got.ink;
  const visible = (h: string) => contrast(h, bg) >= 3;
  const vivid = () => free().filter(visible).sort((a, b) => hueSat(b).sat - hueSat(a).sat);
  if (!got.accent) { const a = vivid()[0]; got.accent = a && hueSat(a).sat > 0.12 ? a : ink; if (a && got.accent === a) how.push(`Accent: ${a} (the most vivid color that shows on the ground).`); }
  const warm = (h: string) => { const { hue, sat } = hueSat(h); return sat > 0.2 && (hue < 50 || hue >= 320); };
  const cool = (h: string) => { const { hue, sat } = hueSat(h); return sat > 0.2 && hue >= 70 && hue < 260; };
  if (!got.up) { const c = vivid().find(cool); if (c) { got.up = c; how.push(`Up: ${c} (a cool color).`); } }
  if (!got.down) { const c = vivid().find(warm); if (c) { got.down = c; how.push(`Down: ${c} (a warm color).`); } }
  if (!got.up || !got.down) how.push(`${!got.up && !got.down ? "Up and down" : !got.up ? "Up" : "Down"} use${!got.up && !got.down ? "" : "s"} the accent: the palette has no ${!got.up && !got.down ? "cool or warm" : !got.up ? "cool" : "warm"} color that shows on the ground. Label a color “up” or “down” to choose.`);
  how.push(`Layout: ${layout}, from the direction's intention.`);
  return { bg, ink, soft: mix(ink, bg, 0.42), line: mix(ink, bg, 0.82), accent: got.accent!, up: got.up ?? got.accent!, down: got.down ?? got.accent!, layout, from: look.name, how };
}
