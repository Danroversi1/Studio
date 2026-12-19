import { createHash } from "node:crypto";
import type { BubbleEntry } from "../bubbles/select";
import type { Concern } from "./concerns";
import { candidate, currentLink, type Contract, type LinkRow, type Stake } from "../ticker/market-stakes";
import { withinDeadline } from "../ticker/observatory";
import { move } from "./world-cues";
import { realDateOf } from "../knowledge/timeline";

export type Signal = {
  suggested?: "reinforce" | "counter";
  linkId?: string;
  key: string;
  title: string;
  date: string;
  source: string;
  url: string;
  reason: string;
};
type Snapshot = { run_date: string; items: BubbleEntry[] };
type Quote = { series_id: string; day: string; value: number };
type Markets = { day: number; links: LinkRow[]; markets: Contract[]; stakes: Stake[] };
const clean = (s: string) => s.trim().replace(/\s+/g, " ");
const headline = (s: string) =>
  clean(s)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
function safeUrl(s: string | null) {
  try {
    const u = new URL(s ?? "");
    return ["http:", "https:"].includes(u.protocol) && !u.username && !u.password ? u.href : "";
  } catch {
    return "";
  }
}

// Manual review and rehearsal must agree on the key used by approved notes.
export function reportSignal(item: BubbleEntry, date: string, reason: string): Signal {
  const hash = createHash("sha256").update(headline(item.title)).digest("hex").slice(0, 16);
  return {
    key: "news:" + item.item_id + ":" + hash,
    title: clean(item.title),
    date,
    source: "News · " + clean(item.source),
    url: safeUrl(item.url),
    reason,
  };
}

const stop = new Set(
  "and for are but not has its how can was who new our his her their into could may why what when out all over about".split(
    " ",
  ),
);
export function reports(snapshots: Snapshot[], through: string, title: string, stake?: string) {
  const seen = new Set<string>(),
    found: (Signal & { score: number })[] = [];
  const start = realDateOf(-5, through);
  for (const row of [...snapshots].sort((a, b) => b.run_date.localeCompare(a.run_date))) {
    if (row.run_date > through || row.run_date < start) continue;
    for (const item of row.items) {
      const date = (item.published_at ?? item.retrieved_at)?.slice(0, 10);
      if (!date || date > through || item.retrieved_at.slice(0, 10) > through || !item.title || !item.item_id)
        continue;
      const match = candidate(title + " " + (stake ?? ""), item.title);
      const shared = match.shared.filter((w) => !stop.has(w));
      const h = headline(item.title);
      if (shared.length < 2 || seen.has(h) || seen.has(item.item_id)) continue;
      seen.add(h);
      seen.add(item.item_id);
      found.push({
        ...reportSignal(
          item,
          date,
          "Shared words · " + shared.join(", ") + (match.warning ? " · " + match.warning : ""),
        ),
        score: shared.length,
      });
    }
  }
  return found.sort((a, b) => b.score - a.score);
}

export function movements(
  desk: Markets,
  points: Quote[],
  through: string,
  character: string,
  stakeId: string | null,
): Signal[] {
  const stake = desk.stakes.find((s) => s.id === stakeId && s.character_id === character);
  if (!stake) return [];
  return desk.links.flatMap((link) => {
    const m = desk.markets.find((m) => m.id === link.series_id);
    if (
      !m?.local ||
      !currentLink(link, m, stake, desk.day) ||
      !withinDeadline(m.deadline, through) ||
      !["yes", "no"].includes(link.relation)
    )
      return [];
    const change = move(
      points.filter((p) => p.series_id === m.id),
      through,
    );
    if (!change) return [];
    const rising = link.relation === "yes" ? change.delta > 0 : change.delta < 0;
    return [
      {
        key: "market:" + m.id + ":" + through,
        title: clean(m.question),
        date: through,
        source: m.adapter + " · Yes " + change.label + " · linked to " + link.relation.toUpperCase(),
        url: safeUrl(m.url),
        reason:
          (link.relation === "yes" ? "Yes" : "No") +
          " represents the linked future. Its price " +
          (rising ? "rose" : "fell") +
          "." +
          (m.deadline ? " Deadline · " + m.deadline : ""),
      },
    ];
  });
}

// A compact source marker travels with the approved director note through normal withdrawals.
export function evidenceNote(s: Signal, note: string) {
  const clip = (str: string, n: number) =>
    str.length > n
      ? Array.from(str)
          .slice(0, n - 1)
          .join("") + "…"
      : str;
  return `[${s.key}] ${s.date} · ${clip(s.source, 95)} · ${clip(s.title, 200)} — ${clean(note)}`;
}
export function unused(c: { history: Pick<Concern["history"][number], "note">[] }, items: Signal[]) {
  const keys = c.history.map((e) => e.note.match(/^\[([^\]]+)\] /)?.[1]).filter((k): k is string => !!k);
  return items.filter((s) => {
    if (!s.key.startsWith("news:")) return !keys.includes(s.key);
    const [, id, hash] = s.key.split(":");
    return !keys.some(
      (k) => k.startsWith("news:" + id + ":") || (k.startsWith("news:") && k.endsWith(":" + hash)),
    );
  });
}
export function checkedEvidence(signals: Signal[], snapshot: string, note: string) {
  const match = signals.find((s) => JSON.stringify(s) === snapshot);
  if (!match || !note.trim() || note.length > 200) return null;
  const result = evidenceNote(match, note);
  return result.length <= 600 ? result : null;
}
