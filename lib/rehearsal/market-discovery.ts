// Offline replay of verified provider snapshots under a film's standing scope.
// Structured topic and versioned product keys come from the captured feed.
// These links select destinations. A character's own knowledge gate still applies.
import { createHash } from "node:crypto";
import { managedMarkets, type MarketEvent } from "./managed-markets";

const version = "market-discovery-v1" as const;
type Dated = { film: string; observed: number; recorded: number };
type Subject = { topic: string; product: string };
export type Candidate = Dated &
  Subject & {
    market: string;
    source: string;
    kind: "release-date" | "capability";
    question: string;
    deadline: number;
    resolved?: boolean;
  };
export type Conflict = Dated &
  Subject & {
    kind: "rival" | "concern" | "pending-release";
    ref: string;
    open: boolean;
  };
export type Command = Dated & { market: string } & (
    { type: "pin" | "remove" | "auto" } | { type: "undo"; entry: string }
  );
export type Discovery = {
  film: string;
  sources: readonly string[];
  candidates: readonly Candidate[];
  conflicts: readonly Conflict[];
  commands?: readonly Command[];
};
export type Link = Omit<Candidate, keyof Dated | "resolved"> & {
  entry: string;
  ref: string;
  effect: "mood" | "pressure";
};
type Change = ReturnType<typeof managedMarkets>["history"][number];

const valid = (n: number) => Number.isSafeInteger(n) && n > 0;
const present = (s: string) => typeof s === "string" && !!s.trim();
const when = (e: Dated) => Math.max(e.observed, e.recorded);
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const identity = (c: Candidate) => JSON.stringify([c.source, c.topic, c.product, c.question]);

// Multiple versions recorded out of order never rewrite already played days.
function tape<T extends Dated>(items: readonly T[], film: string, through: number, key: (e: T) => string) {
  const visible = items.filter((e) => e.film === film && e.observed <= through && e.recorded <= through);
  const unique = new Set<string>();
  for (const e of visible) {
    const id = JSON.stringify([key(e), e.observed]);
    if (!present(key(e)) || !valid(e.observed) || !valid(e.recorded) || unique.has(id))
      throw Error("Invalid or ambiguous market tape");
    unique.add(id);
  }
  return visible.sort((a, b) => when(a) - when(b) || a.observed - b.observed || compare(key(a), key(b)));
}

export function discoverMarkets(input: Discovery, through: number) {
  const { film } = input;
  if (!valid(through) || !present(film)) throw Error("Invalid discovery window");
  const feed = tape(
    input.candidates.filter((c) => present(c.source) && input.sources.includes(c.source)),
    film,
    through,
    (c) => c.market,
  );
  const conflicts = tape(input.conflicts, film, through, (c) => c.ref);
  const commands = tape(input.commands ?? [], film, through, (c) => c.market);
  const first = new Map<string, Candidate>(),
    live = new Map<string, Conflict>();
  const events: MarketEvent[] = [];
  const matches: Map<string, Conflict[]>[] = [];
  let seq = 0;
  for (let day = 1; day <= through; day++) {
    const stamp = (market: string) => ({ film, market, observed: day, recorded: day, seq: ++seq });
    for (const c of feed.filter((c) => when(c) === day)) {
      if (
        ![c.topic, c.product, c.question].every(present) ||
        !valid(c.deadline) ||
        !["release-date", "capability"].includes(c.kind)
      ) {
        // Ignore unrelated listings. An already admitted contract that
        // leaves the allowed scope must cease contributing immediately.
        if (first.has(c.market)) events.push({ ...stamp(c.market), type: "revoke" });
        continue;
      }
      // Bind the exact original question AND source/subject in the internal
      // terms key. Even a metadata-only change must trip the existing review.
      const terms = { kind: c.kind, deadline: c.deadline, question: identity(c) };
      events.push({ ...stamp(c.market), type: "terms", ...terms });
      if (!first.has(c.market)) {
        first.set(c.market, c);
        events.push({ ...stamp(c.market), type: "authorize", local: true, ...terms });
      }
      if (c.resolved) events.push({ ...stamp(c.market), type: "resolve" });
    }
    for (const c of conflicts.filter((c) => when(c) === day)) {
      if (
        ![c.topic, c.product].every(present) ||
        !["rival", "concern", "pending-release"].includes(c.kind) ||
        typeof c.open !== "boolean"
      )
        throw Error("Invalid conflict");
      if ((live.get(c.ref)?.observed ?? 0) < c.observed) live.set(c.ref, c);
    }
    const today = new Map<string, Conflict[]>();
    for (const [market, c] of first) {
      const prior = matches.at(-1)?.get(market) ?? [];
      const current = [...live.values()]
        .filter((x) => x.open && x.topic === c.topic && x.product === c.product)
        .sort((a, b) => compare(a.ref, b.ref));
      today.set(market, current);
      for (const old of prior)
        if (!current.some((x) => x.ref === old.ref))
          events.push({ ...stamp(market), type: "conflict", ref: old.ref, kind: old.kind, open: false });
      for (const x of current)
        if (!prior.some((old) => old.ref === x.ref && old.kind === x.kind))
          events.push({ ...stamp(market), type: "conflict", ref: x.ref, kind: x.kind, open: true });
    }
    matches.push(today);
  }

  const entry = (h: Change) => {
    const c = first.get(h.market)!;
    return createHash("sha256")
      .update(
        JSON.stringify([
          version,
          film,
          h.day,
          h.market,
          h.action,
          h.reason,
          h.conflicts,
          matches[h.day - 1].get(h.market)?.map((x) => [x.ref, x.kind, x.observed, x.recorded]),
          c.observed,
          c.recorded,
          identity(c),
          c.kind,
          c.deadline,
        ]),
      )
      .digest("hex");
  };
  for (const c of commands) {
    if (c.type === "undo") continue;
    if (!["pin", "remove", "auto"].includes(c.type)) throw Error("Unknown director command");
    events.push({
      film,
      market: c.market,
      type: c.type,
      observed: c.observed,
      recorded: c.recorded,
      seq: ++seq,
    });
  }
  let result = managedMarkets(film, through, events);
  const undos = new Map<string, string>();
  for (const cmd of commands) {
    if (cmd.type !== "undo") continue;
    const { market, observed, recorded } = cmd,
      day = when(cmd);
    // Recompute from the trusted tape. A log ID is a reference, never authority
    // for removing an unrelated, replaced or subsequently pinned subscription.
    const add = result.history
      .filter((h) => h.market === market && h.day <= day && h.action === "add")
      .at(-1);
    if (
      !add ||
      add.reason !== "open conflict" ||
      add.day >= observed ||
      entry(add) !== cmd.entry ||
      !result.days[day - 1].context.includes(market) ||
      commands.some((c) => c.type !== "undo" && c.market === market && when(c) > add.day && when(c) <= day)
    )
      throw Error("Stale market undo");
    events.push({ film, market, type: "remove", observed, recorded, seq: ++seq });
    undos.set(JSON.stringify([day, market]), cmd.entry);
    result = managedMarkets(film, through, events);
  }

  const history = result.history.map((h) => {
    const c = first.get(h.market)!;
    const undoOf = undos.get(JSON.stringify([h.day, h.market]));
    const reason = undoOf
      ? "director undid automatic addition"
      : h.reason === "open conflict"
        ? c.source +
          " " +
          c.kind +
          " matched " +
          c.topic +
          " / " +
          c.product +
          " for " +
          h.conflicts.join(", ")
        : h.reason;
    return { ...h, entry: entry(h), reason, undoOf };
  });
  const additions = new Map<string, string>();
  const days = result.days.map((d) => {
    for (const h of history) if (h.day === d.day && h.action === "add") additions.set(h.market, h.entry);
    const links: Link[] = [];
    for (const market of d.context) {
      const { source, topic, product, kind, question, deadline } = first.get(market)!;
      for (const x of matches[d.day - 1].get(market) ?? []) {
        links.push({
          market,
          source,
          topic,
          product,
          kind,
          question,
          deadline,
          entry: additions.get(market)!,
          ref: x.ref,
          effect: x.kind === "concern" ? "mood" : "pressure",
        });
      }
    }
    return { ...d, links };
  });
  return { version, days, history };
}
