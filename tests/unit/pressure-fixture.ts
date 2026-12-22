// Dated fictional provider export. No per-contract authorizations, model
// calls, private project material or real market claims.
import { capturedQuote } from "../../lib/rehearsal/rival-reading";
import { rivalTape } from "./rival-fixture";
import { anchor, date } from "./standing-fixture";
import type { Candidate, Discovery } from "../../lib/rehearsal/market-discovery";
import type { MarketReader, ContractQuote, Interest } from "../../lib/rehearsal/rival-reading";
import { replayWatch } from "../../lib/rehearsal/concern-watch";
import { launchCalendar } from "../../lib/rehearsal/launch-calendar";
export function pressureFixture() {
  const { world, tape, reader, launches } = rivalTape();
  const film = world.project,
    actor = world.raw.actors[0];
  const release: Candidate = {
    film,
    market: "m",
    source: "kalshi",
    observed: 3,
    recorded: 3,
    topic: "public-access",
    product: "fourth-release",
    kind: "release-date",
    deadline: 25,
    question: world.raw.desk.markets[0].question,
  };
  const capability: Candidate = {
    ...release,
    market: "bench",
    source: "polymarket",
    observed: 8,
    recorded: 9,
    topic: "audit-score",
    product: "challenge",
    kind: "capability",
    deadline: 30,
    question: "Will the independent comparison exceed its benchmark?",
  };
  const concern = {
    film,
    product: capability.product,
    topic: capability.topic,
    kind: "concern" as const,
    ref: "performance-review",
    observed: 10,
    recorded: 11,
    open: true,
  };
  const input: Discovery = {
    film,
    sources: ["kalshi", "polymarket"],
    candidates: [release, capability],
    conflicts: [
      {
        film,
        product: release.product,
        topic: release.topic,
        kind: "pending-release",
        ref: "next-window",
        observed: 5,
        recorded: 5,
        open: true,
      },
      concern,
      { ...concern, observed: 16, recorded: 16, open: false },
    ],
  };
  const quote = (c: Candidate, day: number, value: number): ContractQuote => ({
    market: c.market,
    film,
    day,
    recorded: day,
    value,
    source: c.source,
    deadline: c.deadline,
    kind: c.kind,
    question: c.question,
  });
  const quotes = [
    ...world.raw.prices.map((p) => capturedQuote(release, anchor, p)),
    quote(capability, 13, 40),
    quote(capability, 14, 55),
  ];
  const stake = world.raw.desk.stakes[0];
  actor.concerns.push({
    ...actor.concerns[0],
    id: "performance-review",
    stake: "audit-risk",
    title: "The other product may beat our benchmark",
  });
  const interest = (c: Candidate, ref: string): Interest => ({
    film,
    actor: reader,
    day: 1,
    ref,
    earliest: 20,
    latest: 30,
    stake: c === release ? stake.id : "audit-risk",
    weight: c === release ? stake.weight : -70,
    relation: "yes",
    topic: c.topic,
    product: c.product,
    kind: c.kind,
    relevance: 1,
    event: c.product,
  });
  const viewer: MarketReader = {
    actor,
    film,
    anchor,
    today: date(23),
    interests: [interest(release, "next-window"), interest(capability, "performance-review")],
    quotes,
  };
  // Use the news-only standing watch exactly once. No legacy market link
  // or market match participates in the new reading.
  world.raw.desk.links = [];
  const { attention } = replayWatch(world, reader, tape);
  const calendar = launchCalendar(attention, launches, 23);
  const confirmed = calendar.confirmed.map((row) => ({
    ...row,
    event: row.product,
    relevance: row.product === "Model B2" ? 0.25 : 1,
  }));
  return { input, viewer, confirmed, attention };
}
