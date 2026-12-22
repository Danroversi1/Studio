// Private, single-reader projection. Discovery grants no access to a
// different film, an actor's private stake or quotes from another edition.
import type { Candidate, Discovery } from "./market-discovery";
import { discoverMarkets } from "./market-discovery";
import { reaction } from "../ticker/appraisal";
import { sharedThrough } from "../characters/world-cues";
import { realDateOf, storyDayOf } from "../knowledge/timeline";
import { alertness } from "./silence";
import type { Actor } from "./types";
import type { LaunchForecast } from "./launch-pressure";

export type ContractQuote = {
  film: string;
  market: string;
  source: string;
  question: string;
  kind: "release-date" | "capability";
  deadline: number;
  day: number;
  recorded: number;
  value: number;
};
// Capture day is the date of actual receipt in UTC, even when it is
// later than the trading day or crosses a month boundary.
export function capturedQuote(
  candidate: Candidate,
  anchor: string,
  row: { series_id: string; day: string; fetched_at: string; value: number },
): ContractQuote {
  const { film, market, source, question, kind, deadline } = candidate;
  if (
    row.series_id !== market ||
    !/^\d{4}-\d{2}-\d{2}T.*(Z|[+-]\d\d:\d\d)$/.test(row.fetched_at) ||
    !Number.isFinite(Date.parse(row.fetched_at)) ||
    realDateOf(1, row.day) !== row.day ||
    realDateOf(1, row.fetched_at.slice(0, 10)) !== row.fetched_at.slice(0, 10)
  )
    throw Error("Wrong capture");
  const day = storyDayOf(row.day, anchor),
    recorded = storyDayOf(new Date(row.fetched_at).toISOString(), anchor);
  if (!positive(day) || !positive(recorded) || recorded < day) throw Error("Wrong capture");
  return { film, market, source, question, kind, deadline, day, recorded, value: row.value };
}
// The semantic direction belongs to the actor's dated objective, never
// inferred by matching headline words or by a positive price move alone.
export type Interest = {
  film: string;
  actor: string;
  day: number;
  ref: string;
  product: string;
  topic: string;
  kind: ContractQuote["kind"];
  event: string;
  relation: "yes" | "no";
  stake: string;
  weight: number;
  relevance: number;
  earliest: number;
  latest: number;
};
export type MarketReader = {
  actor: Actor;
  film: string;
  anchor: string;
  today: string;
  interests: readonly Interest[];
  quotes: readonly ContractQuote[];
};
type Snapshot = ReturnType<typeof discoverMarkets>;
type Link = Snapshot["days"][number]["links"][number];
type Reading = {
  key: string;
  ref: string;
  entry: string;
  market: string;
  effect: Link["effect"];
  prior: number;
  current: number;
  forecast: LaunchForecast;
  interest: Interest;
};
const exact = (l: Link, x: Interest) =>
  l.ref === x.ref &&
  l.product === x.product &&
  l.topic === x.topic &&
  l.kind === x.kind &&
  positive(x.earliest) &&
  positive(x.latest) &&
  x.earliest <= l.deadline &&
  l.deadline <= x.latest;
const positive = (n: number) => Number.isSafeInteger(n) && n >= 1;

export function readRivals(catalogue: Discovery, r: MarketReader, day: number, watchNews = 0) {
  if (
    !positive(day) ||
    !Number.isSafeInteger(watchNews) ||
    watchNews < 0 ||
    !r.film ||
    r.film !== catalogue.film ||
    !r.actor.id.trim() ||
    realDateOf(1, r.anchor) !== r.anchor ||
    realDateOf(1, r.today) !== r.today
  )
    throw Error("Invalid private scope");
  const { actor } = r;
  const through = sharedThrough(r.anchor, day, actor.role, actor.role);
  const reached = storyDayOf(through, r.anchor);
  const list = discoverMarkets(catalogue, day);
  const state = list.days[day - 1];
  const attention = Math.max(
    0,
    (alertness(actor, actor.stress, actor.happiness) >= 0.75 ? 2 : 1) - watchNews,
  );
  const data: Reading[] = [];
  const readings: Omit<Reading, "interest">[] = [];
  const forecasts: LaunchForecast[] = [];
  const occupied = new Set<string>();
  const exists = (n: number, l: Link) =>
    list.days[n - 1]?.links.some(
      (s) =>
        s.entry === l.entry &&
        s.market === l.market &&
        s.ref === l.ref &&
        s.effect === l.effect &&
        s.source === l.source &&
        s.question === l.question &&
        s.deadline === l.deadline &&
        s.kind === l.kind,
    );
  for (const l of state.links) {
    if (
      through > r.today ||
      reached < 2 ||
      day > l.deadline ||
      !exists(reached, l) ||
      !exists(reached - 1, l)
    )
      continue;
    const matches = r.interests.filter(
      (x) =>
        x.actor === actor.id && x.film === r.film && positive(x.day) && x.day <= reached - 1 && exact(l, x),
    );
    if (matches.length !== 1) continue;
    const interest = matches[0];
    const { event, relation, stake, weight, relevance } = interest;
    if (
      !event.trim() ||
      !stake.trim() ||
      !["yes", "no"].includes(relation) ||
      !Number.isFinite(weight) ||
      Math.abs(weight) > 100 ||
      !Number.isFinite(relevance) ||
      relevance <= 0 ||
      relevance > 1 ||
      !actor.concerns.some((c) => c.stake === stake && c.fade >= 0 && c.intensity - (day - 1) * c.fade > 0)
    )
      continue;
    function close(n: number) {
      const rows = r.quotes.filter(
        (q) =>
          q.film === r.film &&
          q.source === l.source &&
          q.market === l.market &&
          q.day === n &&
          positive(q.recorded) &&
          q.recorded >= q.day &&
          q.recorded <= reached,
      );
      const q = rows[0];
      if (
        rows.length !== 1 ||
        q.question !== l.question ||
        q.kind !== l.kind ||
        q.deadline !== l.deadline ||
        !Number.isFinite(q.value) ||
        q.value < 0 ||
        q.value > 100
      )
        return;
      return q.value;
    }
    const prior = close(reached - 1),
      current = close(reached);
    if (prior === undefined || current === undefined) continue;
    const drift = ((current - prior) * (relation === "yes" ? 1 : -1)) / 100;
    const source = JSON.stringify([l.source, l.market]);
    data.push({
      key: event,
      entry: l.entry,
      market: l.market,
      effect: l.effect,
      prior,
      current,
      ref: l.ref,
      interest,
      forecast: {
        event,
        source,
        date: through,
        deadline: realDateOf(l.deadline, r.anchor),
        probability: (relation === "yes" ? current : 100 - current) / 100,
        drift,
        relevance,
      },
    });
  }
  // Ambiguous event identity must not manufacture multiple votes or
  // charge the same event twice under different names.
  const identity = new Map<string, string>();
  for (const { forecast: q } of data) {
    const prior = identity.get(q.source);
    if (prior && prior !== q.event) throw Error("Ambiguous underlying event");
    identity.set(q.source, q.event);
  }
  // One attention slot and mood movement per underlying development.
  // Multiple pressure quotes for a single event are averaged downstream.
  data.sort(
    (a, b) =>
      b.interest.relevance - a.interest.relevance ||
      a.forecast.deadline.localeCompare(b.forecast.deadline) ||
      a.forecast.source.localeCompare(b.forecast.source) ||
      a.ref.localeCompare(b.ref),
  );
  let stress = 0,
    happiness = 0;
  const mood = new Set<string>(),
    pressure = new Set<string>();
  for (const item of data) {
    const { interest, ...visible } = item;
    if (!occupied.has(item.key) && occupied.size >= attention) continue;
    const seen = item.effect === "pressure" ? pressure : mood;
    const id = item.effect === "pressure" ? item.forecast.source : item.key;
    if (seen.has(id)) continue;
    occupied.add(item.key);
    seen.add(id);
    readings.push(visible);
    if (item.effect === "pressure") forecasts.push(item.forecast);
    else {
      const change = reaction(item.current - item.prior, [
        { weight: interest.weight, relation: interest.relation },
      ]);
      stress += change.stress;
      happiness += change.happiness;
    }
  }
  return {
    day,
    through,
    readings,
    forecasts,
    stress: Math.min(10, stress),
    happiness: Math.min(10, happiness),
  };
}
