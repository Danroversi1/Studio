import { storyKey, type BubbleEntry } from "../bubbles/select";
import { movements, reports, unused } from "../characters/concern-evidence";
import { influenced, type Influence } from "../characters/influences";
import { matchRule, move, sharedThrough } from "../characters/world-cues";
import { realDateOf } from "../knowledge/timeline";
import type { Region } from "../society/sources";
import { reaction } from "../ticker/appraisal";
import { candidate, type Contract, type LinkRow, type Stake } from "../ticker/market-stakes";
import { DAYS, type Actor, type Cue, type Exposure, type Seed, type Survey } from "./types";

export type Raw = {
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
export function makeSeed(raw: Raw): Seed {
  const { day, anchor, today, desk, regions } = raw;
  if (day !== desk.day) throw Error("Stale story day");
  const exposures: Exposure[] = [];
  for (const actor of raw.actors) {
    const snapshots = raw.snapshots.filter((x) => x.character_id === actor.id);
    const rules = raw.rules
      .filter((r) => r.character_id === actor.id)
      .map((r) => ({ ...r, tend_text: null }));
    const seen = new Set<string>();
    for (let d = day; d < day + DAYS; d++) {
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
      exposures.push({ actor: actor.id, day: d, through, coverage, surveys, cues });
      if (!through) continue;
      const before = realDateOf(0, through);
      const points = raw.prices.filter((p) => p.day === through || p.day === before);
      const eligible = snapshots
        .filter((s) => inTime(s) && s.run_date <= through && s.run_date >= realDateOf(-5, through))
        .map((s) => ({
          ...s,
          items: s.items.filter(
            (i) =>
              i.title &&
              i.item_id &&
              Number.isInteger(i.version) &&
              [i.retrieved_at, i.published_at ?? i.retrieved_at].every(
                (t) => t && Date.parse(t) < Date.parse(realDateOf(2, through) + "T00:00:00Z"),
              ),
          ),
        }));
      const fresh = new Set<string>();
      for (const c of actor.concerns) {
        if (c.intensity - (d - day) * c.fade <= 0) continue;
        const history = (c.used ?? []).map((k) => ({ note: "[" + k + "] " }));
        const stake = desk.stakes.find(
          (s) => s.id === c.stake && s.character_id === actor.id && s.day <= day,
        );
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
        // An article may focus attention, but word overlap cannot establish
        // agreement, truth, or a particular direction of emotional change.
        const news = unused({ history }, reports(eligible, through, c.title, stake?.body));
        for (const signal of news) {
          // The manual evidence picker supports loose suggestions. A replay
          // needs another anchor before it assumes the person followed one.
          const overlap = candidate(c.title + " " + (stake?.body ?? ""), signal.title).shared;
          const matching = matchRule(rules, actor.id, signal.title);
          if (overlap.length < 3 && !matching) continue;
          const itemId = signal.key.split(":")[1];
          const item = eligible
            .flatMap((s) => s.items)
            .find((i) => i.item_id === itemId && i.title.trim().replace(/\s+/g, " ") === signal.title);
          if (!item) continue;
          const headline = storyKey(item);
          if (seen.has(headline) || seen.has(itemId)) continue;
          fresh.add(headline);
          fresh.add(itemId);

          cues.push({
            id: signal.key + ":" + item.version,
            subject: "story:" + headline,
            type: "Report",
            date: signal.date,
            title: signal.title,
            reason: signal.reason + (matching ? " · Possible rule match — " + matching.rule.when_text : ""),
            concern: c.id,
            effect: "uncertain",
            stress: 0,
            happiness: 0,
          });
        }
      }
      for (const id of fresh) seen.add(id);
    }
  }
  const actors = raw.actors.map((a) => ({
    ...a,
    concerns: a.concerns.map((c) => ({
      ...c,
      used: undefined,
      stake: desk.stakes.find((s) => s.id === c.stake && s.character_id === a.id && s.day <= day)?.body,
    })),
  }));
  return { day, anchor, today, actors, exposures, regions };
}
