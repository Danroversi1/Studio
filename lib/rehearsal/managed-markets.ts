// Offline film catalogue only. Admission can come from a previously approved
// scope. It never grants character access, which still requires replayWatch.
type Terms = { kind: "release-date" | "capability"; question: string; deadline: number };
const priorities = { "pending-release": 3, concern: 2, rival: 1 };
type Conflict = keyof typeof priorities;
export type MarketEvent = {
  film: string;
  market: string;
  observed: number;
  recorded: number;
  seq: number;
} & (
  | ({ type: "authorize"; local: true } & Terms)
  | ({ type: "terms" } & Terms)
  | { type: "conflict"; ref: string; kind: Conflict; open: boolean }
  | { type: "pin" | "remove" | "auto" | "resolve" | "revoke" }
);
type Change = { day: number; market: string; action: string; reason: string; conflicts: string[] };
type Snapshot = {
  day: number;
  active: string[];
  context: string[];
  overflow: string[];
  review: string[];
  routine: number;
};
const capacity = 12,
  budget = 2;
const positive = (n: number) => Number.isSafeInteger(n) && n > 0;
const exact = (a: Terms, b: Terms) =>
  a.kind === b.kind && a.question === b.question && a.deadline === b.deadline;
const byId = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

function read(market: string, day: number, events: MarketEvent[]) {
  let terms: Terms | undefined, approval: Terms | undefined;
  let resolved = false,
    review = false,
    excluded = false,
    pin: MarketEvent | undefined;
  const conflicts = new Map<string, Conflict>();
  for (const e of events) {
    if (e.observed > day || e.recorded > day) continue;
    switch (e.type) {
      case "terms":
        if (terms && !exact(terms, e)) {
          approval = undefined;
          review = true;
        }
        terms = e;
        break;
      case "authorize":
        approval = e.local === true ? e : undefined;
        if (approval && terms && exact(terms, approval)) review = false;
        break;
      case "revoke":
        approval = undefined;
        break;
      case "resolve":
        resolved = true;
        break;
      case "pin":
        pin ??= e;
        excluded = false;
        break;
      case "remove":
      case "auto":
        excluded = e.type === "remove";
        pin = undefined;
        break;
      case "conflict":
        if (!e.open) conflicts.delete(e.ref);
        else if (e.ref.trim() && Object.hasOwn(priorities, e.kind)) conflicts.set(e.ref, e.kind);
        break;
    }
  }
  if (terms && approval && !exact(terms, approval)) review = true;
  const block = resolved
    ? "resolved"
    : excluded
      ? "director exclusion"
      : terms && day > terms.deadline
        ? "expired"
        : review
          ? "terms need review"
          : !approval ||
              !terms ||
              !positive(terms.deadline) ||
              !terms.question.trim() ||
              (terms.kind !== "release-date" && terms.kind !== "capability")
            ? "outside approved catalogue"
            : "";
  return {
    market,
    block,
    pin,
    review,
    deadline: terms?.deadline ?? Infinity,
    priority: Math.max(0, ...Array.from(conflicts.values(), (k) => priorities[k])),
    conflicts: [...conflicts.keys()].sort(),
  };
}
type Candidate = ReturnType<typeof read>;

// All dates (including the inclusive deadline) are positive story days.
// Rebuild each prefix in observation order so a delayed capture can neither
// undo a newer instruction nor alter an earlier day's result.
export function managedMarkets(film: string, through: number, events: readonly MarketEvent[]) {
  if (!film.trim() || !positive(through)) throw new Error("Expected a film and story day");
  const byMarket = new Map<string, MarketEvent[]>();
  for (const e of events) {
    if (e.film !== film || e.observed > through || e.recorded > through) continue;
    if (!e.market.trim() || !positive(e.observed) || !positive(e.recorded) || !positive(e.seq))
      throw new Error("Invalid catalogue event");
    if (!byMarket.has(e.market)) byMarket.set(e.market, []);
    byMarket.get(e.market)!.push(e);
  }
  const ids = [...byMarket.keys()].sort();
  for (const list of byMarket.values()) {
    list.sort((a, b) => a.observed - b.observed || a.seq - b.seq);
    if (list.some((e, i) => i && e.observed === list[i - 1].observed && e.seq === list[i - 1].seq))
      throw new Error("Ambiguous catalogue event order");
  }
  const history: Change[] = [],
    days: Snapshot[] = [];
  const active = new Map<string, string[]>();
  for (let day = 1; day <= through; day++) {
    const candidates = ids.map((id) => read(id, day, byMarket.get(id)!));
    const available = candidates.filter((c) => !c.block);
    const pins = available
      .filter((c) => c.pin)
      .sort(
        (a, b) => a.pin!.observed - b.pin!.observed || a.pin!.seq - b.pin!.seq || byId(a.market, b.market),
      );
    const ranked = available
      .filter((c) => !c.pin && c.priority)
      .sort((a, b) => b.priority - a.priority || a.deadline - b.deadline || byId(a.market, b.market));
    const wanted = [...pins, ...ranked].slice(0, capacity);
    const context = wanted.map((c) => c.market);
    const review = candidates.filter((c) => c.review).map((c) => c.market);
    const overflow = pins.slice(capacity).map((c) => c.market);
    const log = (c: Candidate, action: string, reason: string) => {
      history.push({
        day,
        market: c.market,
        action,
        reason,
        conflicts: c.conflicts.length ? c.conflicts : (active.get(c.market) ?? []),
      });
    };
    const retire = (c: Candidate, reason: string) => {
      log(c, "retire", reason);
      active.delete(c.market);
    };
    const add = (c: Candidate, reason: string) => {
      log(c, "add", reason);
      active.set(c.market, c.conflicts);
    };
    for (const c of candidates) {
      if (c.review && !days.at(-1)?.review.includes(c.market)) log(c, "review", "terms need review");
      if (overflow.includes(c.market) && !days.at(-1)?.overflow.includes(c.market))
        log(c, "overflow", "pin capacity exceeded");
      if (active.has(c.market) && (c.block || overflow.includes(c.market)))
        retire(c, c.block || "pin capacity exceeded");
    }
    // Manual actions and safety stops never wait for routine churn.
    const dropped = candidates
      .filter((c) => active.has(c.market) && !context.includes(c.market))
      .sort((a, b) => a.priority - b.priority || b.deadline - a.deadline || byId(b.market, a.market));
    for (const c of pins.slice(0, capacity)) {
      if (active.has(c.market)) continue;
      if (active.size >= capacity) retire(dropped.shift()!, "displaced by pin");
      add(c, "director pin");
    }
    let routine = 0;
    for (const c of dropped.slice(0, budget)) {
      retire(c, c.priority ? "lower priority" : "no open conflict");
      routine++;
    }
    for (const c of wanted) {
      if (active.has(c.market)) active.set(c.market, c.conflicts);
      else if (routine < budget && active.size < capacity) {
        add(c, "open conflict");
        routine++;
      }
    }
    // Rows awaiting routine retirement cannot supply context.
    days.push({
      day,
      active: [...active.keys()].sort(),
      context: context.filter((id) => active.has(id)),
      overflow,
      review,
      routine,
    });
  }
  return { days, history };
}
