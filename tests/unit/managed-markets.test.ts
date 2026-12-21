import assert from "node:assert/strict";
import test from "node:test";
import { managedMarkets, type MarketEvent } from "../../lib/rehearsal/managed-markets";

const at = (market: string, observed = 1, seq = 1, recorded = observed) => ({
  film: "f",
  market,
  observed,
  recorded,
  seq,
});
const terms = {
  kind: "release-date" as const,
  question: "Will the public release ship this month?",
  deadline: 30,
};
const admit = (
  market: string,
  t: Pick<Extract<MarketEvent, { type: "terms" }>, "question" | "kind" | "deadline"> = terms,
): MarketEvent[] => [
  { ...at(market), type: "terms", ...t },
  { ...at(market, 1, 2), type: "authorize", local: true, ...t },
];
const issue = (
  market: string,
  kind: "pending-release" | "concern" | "rival" = "concern",
  day = 1,
  open = true,
): MarketEvent => ({ ...at(market, day, 3), type: "conflict", kind, ref: kind + "-" + market, open });
const pinned = (market: string, deadline = 30): MarketEvent[] => [
  ...admit(market, { ...terms, deadline }),
  { ...at(market, 1, 4), type: "pin" },
];

test("Only local catalogue admission, exact terms and dated links count. Replay uses both clocks", () => {
  const events: MarketEvent[] = [
    ...admit("x"),
    { ...issue("x"), recorded: 3 },
    { ...at("x", 2, 4, 5), type: "pin" },
    { ...at("x", 4), type: "remove" },
    ...admit("y"),
    { ...issue("y", "pending-release", 5), recorded: 2 },
    ...admit("z").map((e) => ({ ...e, film: e.type === "authorize" ? "other" : "f" })),
    issue("z"),
    { ...at("q"), type: "terms", ...terms },
    { ...at("q", 1, 2), type: "authorize", local: false, ...terms } as unknown as MarketEvent,
    issue("q"),
    ...admit("stray"),
  ];
  const result = managedMarkets("f", 6, events);
  assert.deepEqual(
    result.days.map((d) => d.context),
    [[], [], ["x"], [], ["y"], ["y"]],
  );
  assert.deepEqual(managedMarkets("f", 6, [...events].reverse()), result);
  for (let n = 1; n <= 6; n++) {
    const prefix = managedMarkets(
      "f",
      n,
      events.filter((e) => e.observed <= n && e.recorded <= n),
    );
    assert.deepEqual(prefix.days, result.days.slice(0, n));
    assert.deepEqual(
      prefix.history,
      result.history.filter((e) => e.day <= n),
    );
  }
  assert.throws(() => managedMarkets("f", 2, [...events, ...admit("x")]), /Ambiguous/);
});

test("A changed question, kind or deadline blocks a pinned market through a reversion until reauthorized", () => {
  const events: MarketEvent[] = [];
  const changes = [{ question: terms.question + " " }, { deadline: 29 }, { kind: "capability" as const }];
  for (const [i, change] of changes.entries()) {
    const m = String(i);
    events.push(
      ...pinned(m),
      { ...at(m, 2), type: "terms", ...terms, ...change },
      { ...at(m, 3), type: "terms", ...terms },
      { ...at(m, 4), type: "authorize", local: true, ...terms },
    );
  }
  const { days, history } = managedMarkets("f", 4, events);
  assert.deepEqual(
    days.map((d) => d.context.length),
    [3, 0, 0, 3],
  );
  assert.deepEqual(
    days.map((d) => d.review.length),
    [0, 3, 3, 0],
  );
  assert.equal(history.filter((h) => h.action === "review").length, 3);
});

test("Synthetic capped trial fills two slots daily and retires stale conflicts without lending them attention", () => {
  const ids = Array.from({ length: 16 }, (_, i) => String(i).padStart(2, "0"));
  const events = ids.flatMap((id, i) => {
    const kind = i === 15 ? "pending-release" : i === 14 ? "concern" : "rival";
    return [
      ...admit(id, i === 14 ? { kind: "capability", question: "Will the test pass?", deadline: 22 } : terms),
      issue(id, kind),
      issue(id, kind, 8, false),
    ];
  });
  const { days, history } = managedMarkets("f", 13, events);
  assert.deepEqual(days[0].context, ["15", "14"]);
  assert.deepEqual(
    days.map((d) => d.active.length),
    [2, 4, 6, 8, 10, 12, 12, 10, 8, 6, 4, 2, 0],
  );
  assert.ok(days.every((d) => d.routine <= 2));
  assert.ok(days.slice(7).every((d) => d.context.length === 0));
  assert.equal(history.length, 24);
  assert.deepEqual(
    history.filter((h) => h.market === "15").map((h) => h.conflicts),
    [["pending-release-15"], ["pending-release-15"]],
  );
});

test("Manual pins displace a full list immediately. Overflow remains visible and admits when another pin leaves", () => {
  const events: MarketEvent[] = [];
  for (let i = 0; i < 13; i++) {
    const m = "p" + i;
    events.push(...admit(m), { ...at(m, 7, i + 1), type: "pin" });
    if (i < 12) events.push(...admit(String(i)), issue(String(i)));
  }
  events.push({ ...at("p0", 8), type: "remove" }, issue("p0", "rival", 9));
  const { days, history } = managedMarkets("f", 9, events);
  assert.equal(days[5].active.length, 12);
  assert.equal(days[6].routine, 0);
  assert.equal(history.filter((h) => h.reason === "displaced by pin").length, 12);
  assert.deepEqual(days[6].overflow, ["p12"]);
  assert.deepEqual(days[7].overflow, []);
  assert.ok(days[8].context.includes("p12") && !days[8].context.includes("p0"));
  assert.ok(days.every((d) => d.active.length <= 12));
});

test("Expiry, resolution, revocation and director exclusion bypass routine churn. Only a director can lift an exclusion", () => {
  const events: MarketEvent[] = [
    ...pinned("expiry", 2),
    ...pinned("final"),
    ...pinned("denied"),
    ...pinned("hidden"),
    { ...at("final", 3), type: "resolve" },
    { ...at("denied", 3), type: "revoke" },
    { ...at("hidden", 3), type: "remove" },
    issue("hidden", "concern", 4),
    { ...at("hidden", 5), type: "auto" },
    { ...at("final", 5), type: "pin" },
  ];
  for (const m of ["x", "y", "z"]) events.push(...admit(m), issue(m, "rival", 3));
  const { days } = managedMarkets("f", 5, events);
  assert.equal(days[1].context.length, 4);
  assert.deepEqual(days[2].context, ["x", "y"]);
  assert.deepEqual(days[3].context, ["x", "y", "z"]);
  assert.deepEqual(days[4].context, ["hidden", "x", "y", "z"]);
});
