// Offline projection from one reader's replay and a frozen, trusted launch
// catalogue. Relevance does not verify availability. Both records are needed.
import type { Attention } from "./concern-watch";

export type Launch = {
  source: string;
  development: string;
  lab: string;
  product: string;
  region: "US" | "CN" | "EU";
  date: string;
  stage: "available" | "announced";
};
type Confirmed = Pick<Launch, "lab" | "product" | "region" | "date"> & { day: number };
type Expected = Required<Pick<Attention, "source" | "day" | "through" | "deadline" | "change">>;
export type LaunchCalendar = { confirmed: Confirmed[]; expected: Expected[]; gap: number };

const iso = (v: unknown): v is string =>
  typeof v === "string" &&
  /^\d{4}-\d\d-\d\d$/.test(v) &&
  Number.isFinite(Date.parse(v)) &&
  new Date(v).toISOString().slice(0, 10) === v;
const present = (s: unknown): s is string => typeof s === "string" && !!s.trim();
const normalized = (s: string) => s.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();

// Each alias identifies at most one product and region. Duplicate wire
// versions must not multiply a launch. Ambiguity is never resolved by order.
function bind(aliases: Map<string, string | null>, key: string, identity: string) {
  if (!aliases.has(key)) aliases.set(key, identity);
  else if (aliases.get(key) !== identity) aliases.set(key, null);
}

export function launchCalendar(
  attention: readonly Attention[],
  launches: readonly Launch[],
  day: number,
): LaunchCalendar {
  if (!Number.isSafeInteger(day) || day < 1) throw Error("Invalid story day");
  const visible = attention
    .filter(
      (a) => Number.isSafeInteger(a.day) && a.day >= 1 && a.day <= day && iso(a.through) && present(a.source),
    )
    .sort((a, b) => a.day - b.day || a.source.localeCompare(b.source));
  const aliases = new Map<string, string | null>();
  const candidates: { source: string; development: string; key: string; entry: Confirmed }[] = [];
  const prices = new Map<string, Expected>();
  for (const a of visible) {
    const { source, development, day: reached, through } = a;
    if (a.origin === "market") {
      const { deadline, change } = a;
      if (
        a.verdict !== "context" ||
        !iso(deadline) ||
        deadline < through ||
        !present(change) ||
        !/^market:[^:\s]+:\d{4}-\d\d-\d\d$/.test(source) ||
        !source.endsWith(":" + through)
      )
        continue;
      bind(aliases, source, JSON.stringify([deadline, change]));
      if (!prices.has(source)) prices.set(source, { source, day: reached, through, deadline, change });
      continue;
    }
    if (
      (a.origin !== "routine" && a.origin !== "watch") ||
      a.verdict !== "lead" ||
      !/^[0-9a-f]{64}$/.test(source) ||
      !present(development)
    )
      continue;
    for (const l of launches) {
      if (
        l.source !== source ||
        l.development !== development ||
        !iso(l.date) ||
        l.date > through ||
        !present(l.lab) ||
        !present(l.product) ||
        !["US", "CN", "EU"].includes(l.region)
      )
        continue;
      const key = JSON.stringify([normalized(l.lab), normalized(l.product)]);
      const identity = JSON.stringify([key, l.region, l.stage]);
      bind(aliases, "source:" + source, identity);
      bind(aliases, "story:" + development, identity);
      if (l.stage !== "available") continue;
      bind(aliases, "version:" + key, l.region);
      const entry = {
        lab: l.lab.trim(),
        product: l.product.trim(),
        region: l.region,
        date: l.date,
        day: reached,
      };
      candidates.push({ source, development, key, entry });
    }
  }
  const unique = new Map<string, Confirmed>();
  for (const { source, development, key, entry } of candidates) {
    if (
      !aliases.get("source:" + source) ||
      !aliases.get("story:" + development) ||
      !aliases.get("version:" + key)
    )
      continue;
    const first = unique.get(key);
    if (!first || (first.day === entry.day && JSON.stringify(entry) < JSON.stringify(first)))
      unique.set(key, entry);
  }
  const confirmed = Array.from(unique.values()).sort(
    (a, b) =>
      a.day - b.day ||
      a.date.localeCompare(b.date) ||
      a.lab.localeCompare(b.lab) ||
      a.product.localeCompare(b.product),
  );
  const expected = Array.from(prices.values()).filter((p) => aliases.get(p.source));
  return { confirmed, expected, gap: confirmed.length };
}
