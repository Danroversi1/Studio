import { storyKey, type BubbleEntry } from "../bubbles/select";
import { movements, reportSignal, unused } from "../characters/concern-evidence";
import { influenced, type Influence } from "../characters/influences";
import { move, sharedThrough } from "../characters/world-cues";
import { realDateOf } from "../knowledge/timeline";
import type { Region } from "../society/sources";
import { reaction } from "../ticker/appraisal";
import type { Contract, LinkRow, Stake } from "../ticker/market-stakes";
import type { ReportPair } from "./judge-batches";
import { reportReader } from "./report-leads";
import { DAYS, type Actor, type Cue, type Exposure, type ReportReach, type Seed, type Survey } from "./types";

export type Raw = {
  schedule?: { prior?: ReportReach };
  day: number;
  anchor: string | null;
  today: string;
  regions: Region[];
  actors: Actor[];
  desk: { day: number; markets: Contract[]; stakes: Stake[]; links: LinkRow[] };
  influences: (Influence & { root_id: string })[];
  snapshots: { character_id: string; run_date: string; updated_at?: string; items: BubbleEntry[] }[];
  prices: { series_id: string; day: string; value: number; fetched_at: string }[];
  rules: { character_id: string; when_text: string; stress: number; happiness: number }[];
  surveys: Record<string, Survey[]>;
};

// This is the only conversion of raw, film-private rows to the director's sandbox.
// The story is frozen at day. Only dated external observations move forward.
export function makeSeed(raw: Raw, inspect?: (pair: ReportPair) => void): Seed {
  const { day, anchor, today, desk, regions } = raw;
  if (day !== desk.day) throw Error("Stale story day");
  // Reuse only what was actually available to this reader on prior days.
  // Rebuilding those days from today's snapshots would backdate corrections.
  const prior = raw.schedule?.prior?.day === day - 1 ? raw.schedule.prior : undefined;
  const reportReach: ReportReach | undefined = raw.schedule
    ? { start: prior?.start ?? day, day, people: [] }
    : undefined;
  const exposures: Exposure[] = [];
  for (const actor of raw.actors) {
    const reached = prior?.people.find((p) => p.actor === actor.id);
    const approvals = new Map(reached?.approved);
    const snapshots = raw.snapshots.filter((x) => x.character_id === actor.id);
    const rules = raw.rules.filter((r) => r.character_id === actor.id).map((r) => r.when_text);
    const concerns = actor.concerns.map((c) => {
      const stake = desk.stakes.find((s) => s.id === c.stake && s.character_id === actor.id && s.day <= day);
      const history = (c.used ?? []).map((k) => ({ note: "[" + k + "] " }));
      return { c, stake, match: reportReader(c, stake?.body, rules), history, approved: new Set(approvals.get(c.id)) };
    });
    const encountered = new Map(reached?.encountered);
    const seen = new Set(reached?.seen);
    const signals = new Map<BubbleEntry, ReturnType<typeof reportSignal>>();
    for (let d = day; d < day + (reportReach ? 1 : DAYS); d++) {
      const date = anchor && sharedThrough(anchor, d, actor.role, actor.role);
      const through = date && date <= today ? date : null;
      const cues: Cue[] = [];
      const inTime = (s: Raw["snapshots"][number]) =>
        !!through &&
        (!s.updated_at || Date.parse(s.updated_at) < Date.parse(through + "T00:00:00Z") + 86400000);
      const coverage = !!through && snapshots.some((s) => s.run_date === through && inTime(s));
      const surveys = through
        ? (raw.surveys[through] ?? []).filter((s) => s.date <= through && regions.includes(s.region))
        : [];
      const exposure: Exposure = { actor: actor.id, day: d, through, coverage, surveys, cues };
      exposures.push(exposure);
      if (!through) continue;
      const before = realDateOf(0, through);
      const points = raw.prices.filter((p) => p.day === through || p.day === before);
      // Use one dated version throughout matching, explanation and identity.
      // A later snapshot supersedes an older copy only once it is in reach.
      const start = realDateOf(-5, through);
      const end = Date.parse(realDateOf(2, through) + "T00:00:00Z");
      const eligible = new Map<string, { item: BubbleEntry; recorded: string }>();
      for (const snapshot of snapshots) {
        if (!inTime(snapshot) || snapshot.run_date > through || snapshot.run_date < start) continue;
        for (const item of snapshot.items) {
          if (
            !item.title ||
            !item.item_id ||
            !item.source_id ||
            !Number.isSafeInteger(item.version) ||
            item.version <= 0 ||
            item.key !== item.item_id + ":" + item.version ||
            ![item.retrieved_at, item.published_at ?? item.retrieved_at].every(
              (t) => t && t.slice(0, 10) <= through && Date.parse(t) < end,
            )
          )
            continue;
          // The publication date is separate from when this exact edition
          // entered the archive. Keep the earliest eligible copy of it.
          const retrieved = Date.parse(item.retrieved_at);
          const recorded = new Date(snapshot.updated_at
            ? Math.max(retrieved, Date.parse(snapshot.updated_at)) : retrieved).toISOString().slice(0, 10);
          const known = eligible.get(item.item_id);
          if (!known || known.item.version < item.version ||
              (known.item.version === item.version && recorded < known.recorded))
            eligible.set(item.item_id, { item, recorded });
        }
      }
      const stories = [...eligible.values()].map(({ item, recorded }) => {
        const date = (item.published_at ?? item.retrieved_at).slice(0, 10);
        const signal = signals.get(item) ?? reportSignal(item, date, "");
        signals.set(item, signal);
        const key = signal.key + ":" + item.version;
        const story = {
          key,
          recorded,
          date: signal.date,
          title: signal.title,
          item: item.item_id,
          reached: encountered.get(key) ?? d,
        };
        return { item, signal, headline: storyKey(item), story };
      });
      // A comparison needs two versions independently available to this reader.
      // Do not infer order from the order of items on a single day.
      const earlier = stories
        .filter((s) => s.story.reached < d)
        .map((s) => s.story)
        .sort((a, b) => b.reached - a.reached || a.key.localeCompare(b.key));
      const fresh = new Set<string>();
      for (const { c, stake, match, history, approved } of concerns) {
        if (c.intensity - (d - day) * c.fade <= 0) continue;
        const direct = movements(desk, points, through, actor.id, stake?.id ?? null);
        const indirect = influenced(
          raw.influences.filter((l) => l.root_id === c.id),
          desk.markets,
          points,
          through,
          day,
          direct,
        );
        for (const s of unused({ history }, [...direct, ...indirect])) {
          const series = s.key.split(":")[1];
          const shift = move(
            points.filter((p) => p.series_id === series),
            through,
          );
          if (!shift) continue;
          const imported = points.filter((p) => p.series_id === series).map((p) => Date.parse(p.fetched_at));
          if (imported.length !== 2 || !imported.every(Number.isFinite)) continue;
          const recorded = new Date(Math.max(...imported)).toISOString().slice(0, 10);
          if (recorded > today) continue;
          const link = desk.links.find(
            (l) => l.series_id === series && l.stake_id === stake?.id && !l.ended_day,
          );
          let stress = 0,
            happiness = 0;
          let effect: Cue["effect"] = "uncertain";
          if (s.suggested) {
            effect = s.suggested === "reinforce" ? "raise" : "lower";
          } else if (stake && link && (link.relation === "yes" || link.relation === "no")) {
            ({ stress, happiness } = reaction(shift.delta, [
              { weight: stake.weight, relation: link.relation },
            ]));
            const rises = shift.delta > 0 === (link.relation === "yes");
            effect = rises ? "raise" : "lower";
          }
          cues.push({
            id: s.key,
            subject: "market:" + series,
            type: "Market",
            movement: shift.delta,
            recorded,
            date: through,
            title: s.title,
            reason: s.source + " · " + s.reason,
            concern: c.id,
            effect,
            stress,
            happiness,
          });
        }
        // The approval marker includes the outlet, while storyKey ignores it.
        // Learn approved story keys only from versions in reach. Check all
        // outlets before offering any, even when a syndicate came first.
        if (history.length) {
          for (const { headline, signal } of stories) {
            if (!unused({ history }, [signal]).length) approved.add(headline);
          }
        }
        const offered = new Set(approved);
        for (const { item, headline, signal, story } of stories) {
          if (seen.has(headline) || seen.has(item.item_id) || offered.has(headline)) continue;
          const lead = match(story, earlier);
          // Only the server-side comparison sees misses. Same availability,
          // corrections and concern history as normal rehearsal. No new cue.
          if (inspect && story.reached === d && !(d === day && actor.scored))
            inspect({
              actor: actor.id,
              day: d,
              through,
              id: story.key,
              headline,
              concern: c.id,
              title: story.title,
              date: story.date,
              aim: c.title,
              test: c.test,
              stake: stake?.body,
              commitment: c.commitment,
              rules,
              baseline: lead ? (lead.investigate ? "investigate" : "lead") : "quiet",
            });
          if (!lead) continue;
          offered.add(headline);
          fresh.add(headline);
          fresh.add(item.item_id);
          const { reason, question, earlier: prior } = lead;
          if (lead.investigate && question) {
            const investigation = {
              id: story.key,
              title: story.title,
              date: story.date,
              recorded: story.recorded,
              question,
              reason,
              concern: c.id,
            };
            (exposure.investigations ??= []).push(investigation);
            continue;
          }
          cues.push({
            id: story.key,
            ...(question && { question }),
            ...(lead.angle && { angle: lead.angle }),
            ...(prior && { earlier: prior }),
            subject: "story:" + headline,
            type: "Report",
            recorded: story.recorded,
            date: signal.date,
            title: signal.title,
            reason,
            concern: c.id,
            effect: "uncertain",
            stress: 0,
            happiness: 0,
          });
        }
      }
      for (const { story } of stories) encountered.set(story.key, story.reached);
      for (const id of fresh) seen.add(id);
    }
    reportReach?.people.push({
      actor: actor.id,
      seen: [...seen],
      encountered: [...encountered],
      approved: concerns.filter(({ approved }) => approved.size).map(({ c, approved }) => [c.id, [...approved]]),
    });
  }
  const actors = raw.actors.map((a) => ({
    ...a,
    concerns: a.concerns.map((c) => ({
      ...c,
      used: undefined,
      stake: desk.stakes.find((s) => s.id === c.stake && s.character_id === a.id && s.day <= day)?.body,
    })),
  }));
  return { day, anchor, today, actors, exposures, regions, ...(reportReach && { reportReach }) };
}
