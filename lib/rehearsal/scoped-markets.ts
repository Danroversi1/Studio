// A replay adapter for the original frozen catalogue. Only trusted director
// commands belong on the tape. A log ID alone is never authorization.
import { discoverMarkets, type Command, type Conflict, type Discovery } from "./market-discovery";
import { readRivals, type MarketReader } from "./rival-reading";

type Undo = Extract<Command, { type: "undo" }>;
type Applied = { market: string; day: number; observed: number; entry: string; conflicts: string[] };
type Refusal = { market: string; day: number; reason: string };
const when = (e: { observed: number; recorded: number }) => Math.max(e.observed, e.recorded);
const positive = (n: number) => Number.isSafeInteger(n) && n > 0;
const pair = (market: string, key: string) => JSON.stringify([market, key]);
const plain = (key: string): string => JSON.parse(key)[1];
const unchanged = "Stops from today. Earlier days and their mood changes stay unchanged.";

// Qualify a subject by market so closing a conflict for one subscription
// cannot suppress a sibling market that shares its topic and product.
// The original matcher still owns the capacity, ranking and terms checks.
function prepare(input: Discovery, through: number) {
  const { film } = input;
  const commands = (input.commands ?? []).filter((c) => c.film === film && when(c) <= through);
  const manual = commands.filter((c) => c.type !== "undo");
  const undos = commands
    .filter((c): c is Undo => c.type === "undo")
    .sort((a, b) => when(a) - when(b) || a.observed - b.observed || a.market.localeCompare(b.market));
  // Validate the raw tape before wrapping identities. Only stale undo is
  // recoverable here. A malformed provider feed remains an invalid replay.
  discoverMarkets({ ...input, commands: manual }, through);
  const candidates = input.candidates
    .filter((c) => c.film === film && when(c) <= through && input.sources.includes(c.source))
    .map((c) => ({ ...c, product: c.product?.trim() ? pair(c.market, c.product) : c.product }));
  const markets = Array.from(new Set(candidates.map((c) => c.market)));
  const events = input.conflicts
    .filter((c) => c.film === film && when(c) <= through)
    .sort((a, b) => when(a) - when(b) || a.observed - b.observed);
  const applied: Applied[] = [],
    refusals: Refusal[] = [];
  function project(): Discovery {
    const conflicts: Conflict[] = [],
      controls: Command[] = [];
    for (const market of markets) {
      const directives = manual
        .filter((c) => c.market === market)
        .sort((a, b) => when(a) - when(b) || a.observed - b.observed);
      const scoped = applied.filter((u) => u.market === market);
      const hidden = new Set<string>(),
        active = new Map<string, Conflict>();
      let latest = 0,
        resume = 0;
      for (let day = 1; day <= through; day++) {
        const changed = new Set<string>();
        for (const c of events) {
          if (when(c) !== day || (active.get(c.ref)?.observed ?? 0) >= c.observed) continue;
          active.set(c.ref, c);
          if (!hidden.has(c.ref)) changed.add(c.ref);
        }
        // A manual exclusion does not expire. Explicit pin/auto instructions
        // replace prior exclusions. A delayed, older instruction cannot win.
        const directive = directives.filter((c) => when(c) === day && c.observed > latest).at(-1);
        const undo = scoped.find((u) => u.day === day);
        if (directive) {
          latest = directive.observed;
          controls.push({ ...directive, observed: day, recorded: day });
          if (directive.type !== "remove") {
            hidden.forEach((k) => changed.add(k));
            hidden.clear();
          }
        } else if (undo) {
          latest = undo.observed;
          // The original allocator processes the retirement immediately. On
          // later days only unsuppressed conflicts can earn a routine slot.
          controls.push({ film, market, observed: day, recorded: day, type: "remove" });
          resume = day + 1;
          for (const ref of undo.conflicts) {
            hidden.add(ref);
            changed.add(ref);
          }
        } else if (day === resume) {
          controls.push({ film, market, observed: day, recorded: day, type: "auto" });
        }
        for (const ref of changed) {
          const c = active.get(ref)!;
          const synthetic = scoped.some((u) => u.day <= day && u.conflicts.includes(ref));
          conflicts.push({
            ...c,
            ...(synthetic && { observed: day, recorded: day }),
            open: c.open && !hidden.has(ref),
            product: pair(market, c.product),
            ref: pair(market, ref),
          });
        }
      }
    }
    return { film, sources: input.sources, candidates, conflicts, commands: controls };
  }
  let tape = project(),
    list = discoverMarkets(tape, through);
  for (const cmd of undos) {
    const day = when(cmd),
      market = cmd.market;
    const add = list.history.filter((h) => h.day <= day && h.market === market && h.action === "add").at(-1);
    const refuse = (reason: string) => refusals.push({ market, day, reason });
    if (
      !positive(cmd.observed) ||
      !positive(cmd.recorded) ||
      !add ||
      add.entry !== cmd.entry ||
      add.day >= cmd.observed
    ) {
      refuse("This automatic addition is no longer current. Reopen the market log.");
      continue;
    }
    if (
      add.reason === "director pin" ||
      tape.commands?.some((c) => c.market === market && when(c) > add.day && when(c) <= day)
    ) {
      refuse("A director instruction protects this market. Check its current setting.");
      continue;
    }
    if (!list.days[day - 1].context.includes(market)) {
      refuse("The market is no longer active. Check its status or terms.");
      continue;
    }
    const refs = new Set<string>();
    for (const snapshot of list.days.slice(add.day - 1, cmd.observed))
      for (const link of snapshot.links)
        if (link.market === market && link.entry === add.entry) refs.add(plain(link.ref));
    if (
      list.days
        .slice(cmd.observed, day)
        .some((snapshot) =>
          snapshot.links.some(
            (link) => link.market === market && link.entry === add.entry && !refs.has(plain(link.ref)),
          ),
        )
    ) {
      refuse("A new conflict has joined this market. Reopen the log to check the scope.");
      continue;
    }
    if (!refs.size) {
      refuse("This market has no automatic conflict to undo.");
      continue;
    }
    applied.push({ market, day, observed: cmd.observed, entry: add.entry, conflicts: [...refs].sort() });
    tape = project();
    list = discoverMarkets(tape, through);
  }
  return { tape, markets, list, applied, refusals };
}

export function scopedMarkets(input: Discovery, through: number) {
  const { list, applied, refusals } = prepare(input, through);
  const days = list.days.map((row) => ({
    ...row,
    links: row.links.map((l) => ({ ...l, ref: plain(l.ref), product: plain(l.product) })),
  }));
  const history = list.history.map((h) => {
    const prior = applied.filter((u) => u.market === h.market && u.day <= h.day).at(-1);
    const undo = prior?.day === h.day && h.action === "retire" ? prior : undefined;
    const conflicts = undo?.conflicts ?? h.conflicts.map(plain);
    let reason = h.reason;
    if (undo) reason = "Undo for " + conflicts.join(", ") + ". " + unchanged;
    else if (h.action === "retire" && h.reason === "director exclusion")
      reason = "Never use this market until a director changes the setting. " + unchanged;
    else if (h.action === "add" && h.reason !== "director pin") {
      const l = days[h.day - 1].links.find((x) => x.market === h.market)!;
      const reentered = prior && conflicts.every((k) => !prior.conflicts.includes(k));
      reason =
        (reentered ? "New conflict after undo. " : "") +
        l.source +
        " " +
        l.kind +
        " matched " +
        l.topic +
        " / " +
        l.product +
        " for " +
        conflicts.join(", ");
    }
    return { ...h, reason, conflicts, undoOf: undo?.entry };
  });
  return { version: "scoped-markets-v1" as const, days, history, refusals };
}

export function readScopedRivals(input: Discovery, reader: MarketReader, day: number, watchNews = 0) {
  const { tape, markets } = prepare(input, day);
  const interests = reader.interests.flatMap((i) =>
    markets.map((m) => ({ ...i, product: pair(m, i.product), ref: pair(m, i.ref) })),
  );
  const row = readRivals(tape, { ...reader, interests }, day, watchNews);
  return { ...row, readings: row.readings.map((r) => ({ ...r, ref: plain(r.ref) })) };
}
