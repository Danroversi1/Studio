// Offline review of captured results only. Nothing here searches, spends or writes.
import { createHash } from "node:crypto";
import { watchIdeas } from "../bubbles/watch-ideas";
import type { Entry } from "../characters/concerns";
import { storyKey } from "../bubbles/select";
import { movements, reportSignal, unused } from "../characters/concern-evidence";
import { validInfluence } from "../characters/influences";
import { sharedThrough } from "../characters/world-cues";
import { withinDeadline } from "../ticker/observatory";
import { realDateOf } from "../knowledge/timeline";
import {
  compareReports,
  relevanceSchema,
  relevanceSystem,
  reviewBatches,
  type Batch,
  type Verdict,
} from "./judge-batches";
import { alertness } from "./silence";
import type { Raw } from "./sources";
import { DAYS, type Actor, type Pressure } from "./types";

// A captured item is either part of the ordinary bubble or a result from
// a followed search. A source's development key groups syndication and
// repeated coverage. A search result without provenance cannot create a turn.
export type Capture = {
  project: string;
  actor: string;
  concern: string;
  development: string;
  origin: "routine" | "watch";
  run: string;
  recorded: string;
  item: Raw["snapshots"][number]["items"][number];
};
export type World = { project: string; raw: Raw; reports: Capture[] };
export type Review = { key: string; batch: Batch };
export type Tape = ReadonlyMap<string, unknown>;
export type Attention = {
  day: number;
  through: string;
  concern: string;
  alert: number;
  reading: "guarded" | "open";
  origin: "routine" | "watch" | "market";
  source: string;
  verdict: Exclude<Verdict, "quiet"> | "context";
  development?: string;
  deadline?: string;
  change?: string;
  influenced?: boolean;
  tone?: "risk first" | "check both sides";
};
type Mood = Pick<Actor, "stress" | "happiness">;
// Called with one actor’s director-loaded entries. Only catalogue
// phrases are suitable for an external feed, never the concern itself.
export function suggestedSearch(
  day: number,
  concern: string,
  entries: Entry[],
  rules: string[],
  avoid: string[],
) {
  return watchIdeas(
    day,
    entries.filter((e) => e.root_id === concern),
    rules,
    avoid,
  );
}
export function captureBubble(project: string, raw: Raw): Capture[] {
  const reports: Capture[] = [];
  for (const s of raw.snapshots) {
    const person = raw.actors.find((a) => a.id === s.character_id);
    if (!person || !s.updated_at) continue;
    for (const item of s.items)
      for (const issue of person.concerns) {
        reports.push({
          project,
          actor: person.id,
          concern: issue.id,
          origin: "routine",
          run: s.run_date,
          recorded: s.updated_at,
          item,
          development: storyKey(item),
        });
      }
  }
  return reports;
}
type Candidate = {
  day: number;
  through: string;
  person: Actor;
  issue: Pressure;
  capture: Capture;
  review: Review;
};
const hash = (x: unknown) => createHash("sha256").update(JSON.stringify(x)).digest("hex");
const isoDay = (v: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  Number.isFinite(Date.parse(v)) &&
  new Date(v).toISOString().slice(0, 10) === v;
function reached(stamp: string, through: string) {
  return (
    typeof stamp === "string" &&
    isoDay(stamp.slice(0, 10)) &&
    /T.*(Z|[+-]\d\d:\d\d)$/.test(stamp) &&
    Date.parse(stamp) < Date.parse(through) + 86400000
  );
}
function active(raw: Raw, a: Actor, c: Pressure, d: number) {
  return (
    !(d === raw.day && a.scored) && c.intensity > 0 && c.fade >= 0 && c.intensity - (d - raw.day) * c.fade > 0
  );
}
function history(c: Pressure) {
  return { history: (c.used ?? []).map((key) => ({ note: "[" + key + "] " })) };
}
function calendar(w: World, id: string) {
  const { raw } = w;
  const matches = raw.actors.filter((a) => a.id === id);
  if (
    !w.project ||
    !id ||
    matches.length !== 1 ||
    raw.desk.day !== raw.day ||
    !raw.anchor ||
    !isoDay(raw.anchor) ||
    !isoDay(raw.today)
  )
    throw Error("Missing watch opening");
  const person = matches[0],
    days: { day: number; through: string }[] = [];
  for (let day = raw.day; day < raw.day + DAYS; day++) {
    const through = sharedThrough(raw.anchor, day, person.role, person.role);
    if (through <= raw.today) days.push({ day, through });
  }
  return { person, days };
}
function candidates(w: World, id: string) {
  const { person, days } = calendar(w, id),
    { raw, project } = w;
  const rules = raw.rules.filter((r) => r.character_id === id).map((r) => r.when_text);
  const out: Candidate[] = [];
  for (const c of w.reports) {
    const issue = person.concerns.find((p) => p.id === c.concern);
    if (
      !issue ||
      c.project !== project ||
      c.actor !== id ||
      !c.development?.trim() ||
      !isoDay(c.run) ||
      !["routine", "watch"].includes(c.origin)
    )
      continue;
    const item = c.item,
      date = (item.published_at ?? item.retrieved_at)?.slice(0, 10);
    if (
      !item.item_id ||
      !item.title.trim() ||
      !item.source_id ||
      item.key !== item.item_id + ":" + item.version ||
      !Number.isSafeInteger(item.version) ||
      item.version < 1 ||
      !date ||
      !isoDay(date)
    )
      continue;
    const window = days.find(
      ({ through }) =>
        c.run <= through &&
        reached(c.recorded, through) &&
        reached(item.retrieved_at, through) &&
        reached(item.published_at ?? item.retrieved_at, through),
    );
    if (!window || !active(raw, person, issue, window.day) || c.run < realDateOf(-5, window.through))
      continue;
    const { day, through } = window;
    if (Date.parse(c.recorded) < Date.parse(item.retrieved_at)) continue;
    const signal = reportSignal(item, date, "");
    if (!unused(history(issue), [signal]).length) continue;
    const stake = raw.desk.stakes.find(
      (s) => s.id === issue.stake && s.character_id === id && s.day <= raw.day,
    );
    const [batch] = reviewBatches(project, raw.day, [
      {
        actor: id,
        day,
        through,
        id: signal.key + ":" + item.version,
        headline: storyKey(item),
        title: signal.title,
        date,
        concern: issue.id,
        aim: issue.title,
        test: issue.test,
        stake: stake?.body,
        commitment: issue.commitment,
        rules,
        baseline: "quiet",
      },
    ]);
    if (batch.page.incompleteRules || batch.page.oversized) continue;
    const key = hash([
      relevanceSystem,
      relevanceSchema,
      batch.page.key,
      c.origin,
      c.development,
      c.run,
      c.recorded,
      item.source_id,
      item.published_at,
      item.retrieved_at,
    ]);
    out.push({ person, issue, day, through, capture: c, review: { key, batch } });
  }
  return out.sort((a, b) => a.day - b.day || a.review.key.localeCompare(b.review.key));
}
// Use the existing private relevance prompt and schema. A caller must
// obtain a recorded judgment via the approved budget gate or a labeled
// offline test fixture. No word-overlap fallback or invented verdict.
export function watchPages(w: World, id: string) {
  return candidates(w, id).map((c) => c.review);
}
function prices(raw: Raw, through: string) {
  const before = realDateOf(0, through);
  const eligible = raw.prices.filter(
    (p) =>
      (p.day === through || p.day === before) &&
      reached(p.fetched_at, through) &&
      Date.parse(p.fetched_at) >= Date.parse(p.day),
  );
  return eligible.filter(
    (p) => eligible.filter((x) => x.day === p.day && x.series_id === p.series_id).length === 1,
  );
}
export function replayWatch(
  w: World,
  id: string,
  tape: Tape,
  enabled = true,
  moods: ReadonlyMap<number, Mood> = new Map(),
) {
  const { raw } = w,
    { person, days } = calendar(w, id);
  const pool = candidates(w, id),
    seen = new Set<string>(),
    attention: Attention[] = [];
  let unavailable = 0;
  for (const { day, through } of days) {
    const state = moods.get(day) ?? person;
    const alert = alertness(person, state.stress, state.happiness);
    if (!Number.isFinite(alert)) throw Error("Invalid perspective");
    const common = { day, through, alert, reading: alert >= 0.75 ? ("guarded" as const) : ("open" as const) };
    // One ordinary report slot always stays available. A standing watch
    // shares a single daily slot across all concerns, two at high alert.
    let ordinary = 1,
      budget = enabled ? (alert >= 0.75 ? 2 : 1) : 0;
    const queue = pool
      .filter((p) => p.day === day && (enabled || p.capture.origin === "routine"))
      .sort(
        (a, b) =>
          Number(a.capture.origin === "watch") - Number(b.capture.origin === "watch") ||
          b.issue.intensity -
            (day - raw.day) * b.issue.fade -
            (a.issue.intensity - (day - raw.day) * a.issue.fade),
      );
    for (const { capture: c, issue, review } of queue) {
      const aliases = ["item:" + c.item.item_id, "story:" + storyKey(c.item), "development:" + c.development];
      if (aliases.some((k) => seen.has(k)) || !(c.origin === "routine" ? ordinary : budget)) continue;
      const reply = tape.get(review.key);
      if (!reply) {
        unavailable++;
        continue;
      }
      const [answer] = compareReports(review.batch, reply);
      if (answer.verdict === "quiet") continue;
      aliases.forEach((k) => seen.add(k));
      if (c.origin === "routine") ordinary--;
      else budget--;
      attention.push({
        ...common,
        origin: c.origin,
        source: hash([
          w.project,
          c.item.item_id,
          c.item.version,
          c.item.title,
          c.item.source_id,
          c.item.published_at,
        ]),
        development: c.development,
        tone: alert >= 0.75 ? "risk first" : "check both sides",
        concern: issue.id,
        verdict: answer.verdict,
      });
    }
    if (!budget) continue;
    const points = prices(raw, through);
    for (const issue of person.concerns) {
      if (!issue.stake || !active(raw, person, issue, day)) continue;
      // Freeze approval at opening. Never infer a new link from similarity
      // or from a director's separate influence annotation.
      const desk = { ...raw.desk, day, links: raw.desk.links.filter((l) => l.day <= raw.day) };
      const signals = unused(history(issue), movements(desk, points, through, id, issue.stake));
      for (const s of signals) {
        if (!budget || seen.has(s.key)) continue;
        const market = desk.markets.find((m) => s.key === "market:" + m.id + ":" + through);
        if (
          !market ||
          !market.deadline.trim() ||
          !withinDeadline(market.deadline, realDateOf(day, raw.anchor!))
        )
          continue;
        const influenced = raw.influences.some(
          (l) => l.root_id === issue.id && l.day <= raw.day && validInfluence(l, market, through, day),
        );
        seen.add(s.key);
        budget--;
        attention.push({
          ...common,
          origin: "market",
          source: s.key,
          concern: issue.id,
          verdict: "context",
          deadline: market.deadline,
          change: s.source,
          influenced,
        });
      }
    }
  }
  return { attention, unavailable };
}

// Build one typed, server-owned job for the existing privateJudgment
// boundary. There is deliberately no generation or client action here.
export function watchJob(w: World, id: string, key: string) {
  const found = watchPages(w, id).find((p) => p.key === key);
  if (!found) throw Error("Stale watch");
  return {
    project: w.project,
    day: w.raw.day,
    purpose: "relevance" as const,
    system: relevanceSystem,
    schema: relevanceSchema,
    input: found.batch.input,
    maxTokens: 650,
    parse: (raw: unknown) => {
      compareReports(found.batch, raw);
      return { key, raw };
    },
  };
}
