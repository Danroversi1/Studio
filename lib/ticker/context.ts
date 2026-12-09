// What the Ticker draws on, the way a character does: the director's treatment and the
// Knowledge Base collections linked to it. Gathered as the signed-in user (RLS applies).
// No model. These shape the written line's point of view and words; figures never come
// from here (the checks hold the line to the reading's own numbers).
import type { supabaseServer } from "../supabase/server";
import { storyWords } from "../knowledge/stories";
import type { Reading } from "./reading";

type Db = Awaited<ReturnType<typeof supabaseServer>>;
export type TickerPurpose = "voice" | "viewpoint" | "background";
export const PURPOSES: [TickerPurpose, string, string][] = [
  ["voice", "Voice", "Writing to echo: how the line should sound."],
  ["viewpoint", "Point of view", "Ideas and beliefs: what the feed cares about and notices."],
  ["background", "Background", "What it knows about the field."],
];
export interface TickerDrawOn {
  treatment: { title: string; excerpt: string } | null;
  knowledge: { title: string; collection: string; purpose: TickerPurpose; note: string; excerpt: string }[];
}

const cut = (s: unknown, n: number) => String(s ?? "").replace(/\r/g, "").replace(/[ \t]+/g, " ").trim().slice(0, n);
export const readingTerms = (r: Pick<Reading, "series">) => storyWords(`${r.series.label} ${r.series.meta?.event ?? ""}`).slice(0, 20);

/**
 * The part of a treatment the writer is given (pure; unit-tested): its opening, where a
 * director says what the project is, then the paragraphs that share the most words with
 * the number being written about, in the treatment's own order.
 */
export function treatmentExcerpt(text: string, terms: string[], max = 6000): string {
  const paras = text.replace(/\r/g, "").split(/\n\s*\n|\n(?=[A-Z0-9#•\-])/).map((p) => p.replace(/\s+/g, " ").trim()).filter((p) => p.length > 0);
  if (!paras.length) return "";
  const picked = new Set<number>();
  let used = 0;
  for (let i = 0; i < paras.length && used < max * 0.45; i++) { picked.add(i); used += paras[i].length + 2; }
  const want = new Set(terms.map((t) => t.toLowerCase()));
  const scored = paras.map((p, i) => ({ i, score: picked.has(i) || !want.size ? 0 : new Set(storyWords(p).filter((w) => want.has(w))).size }))
    .filter((x) => x.score > 0).sort((a, b) => b.score - a.score || a.i - b.i);
  for (const { i } of scored) { if (used + paras[i].length > max) continue; picked.add(i); used += paras[i].length + 2; }
  const order = [...picked].sort((a, b) => a - b);
  return order.map((i, k) => (k && order[k - 1] !== i - 1 ? `[…]\n${paras[i]}` : paras[i])).join("\n").slice(0, max);
}

export async function loadTickerContext(sb: Db, projectId: string, reading: Reading): Promise<TickerDrawOn> {
  const terms = readingTerms(reading);
  const [{ data: set }, { data: links }] = await Promise.all([
    sb.from("ticker_settings").select("treatment_title, treatment_text").eq("project_id", projectId).maybeSingle(),
    sb.from("ticker_knowledge").select("collection_id, purpose, note, knowledge_collections(name, archived_at)").eq("project_id", projectId).is("archived_at", null).order("created_at").limit(8),
  ]);
  const treatment = set?.treatment_text ? { title: cut(set.treatment_title, 200) || "Treatment", excerpt: treatmentExcerpt(String(set.treatment_text), terms) } : null;

  type Link = { collection_id: string; purpose: TickerPurpose; note: string | null; knowledge_collections: { name: string; archived_at: string | null } | null };
  const live = ((links ?? []) as unknown as Link[]).filter((l) => l.knowledge_collections && !l.knowledge_collections.archived_at);
  const knowledge: TickerDrawOn["knowledge"] = [];
  const seen = new Set<string>();
  for (const l of live) {
    if (knowledge.length >= 6) break;
    let ids: string[] = [];
    if (terms.length) {
      const { data: hits } = await sb.rpc("kb_search", { p_project: projectId, p_collections: [l.collection_id], p_terms: terms, p_limit: 2 });
      ids = ((hits ?? []) as { item_id: string }[]).map((h) => h.item_id);
    }
    // Voice and point of view don't depend on the day's subject: with no match, use the collection's newest pieces.
    if (!ids.length && l.purpose !== "background") {
      const { data: all } = await sb.rpc("kb_collection_items", { p_project: projectId, p_collections: [l.collection_id] });
      const pool = ((all ?? []) as { item_id: string }[]).map((x) => x.item_id).slice(0, 300);
      if (pool.length) {
        const { data: newest } = await sb.from("knowledge_items").select("id").in("id", pool).order("published_at", { ascending: false, nullsFirst: false }).limit(2);
        ids = ((newest ?? []) as { id: string }[]).map((x) => x.id);
      }
    }
    ids = ids.filter((id) => !seen.has(id));
    if (!ids.length) continue;
    const { data: items } = await sb.from("knowledge_items").select("id, title, content").in("id", ids);
    for (const i of (items ?? []) as { id: string; title: string; content: string | null }[]) {
      if (knowledge.length >= 6 || !cut(i.content, 40)) continue;
      seen.add(i.id);
      knowledge.push({ title: cut(i.title, 200), collection: l.knowledge_collections!.name, purpose: l.purpose, note: cut(l.note, 300), excerpt: cut(i.content, 700) });
    }
  }
  return { treatment, knowledge };
}

/** What a draft drew on, for the record and the desk. */
export const drewOn = (c: TickerDrawOn) => ({ treatment: c.treatment?.title ?? null, knowledge: c.knowledge.map((k) => ({ title: k.title, collection: k.collection, purpose: k.purpose })) });
