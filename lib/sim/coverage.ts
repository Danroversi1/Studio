import type { BubbleEntry } from "../bubbles/select";
import { eligibility, type LinkRule } from "../knowledge/eligibility";
import { realDateOf } from "../knowledge/timeline";
import type { Timeline, TlDiscovery } from "../knowledge/timeline-data";
import { worldCutoff } from "../society/backdrop";

type Calendar = Pick<Timeline, "anchor" | "worldDay"> & {
  characters: { id: string; reach: number }[];
};

// Work in knowledge dates, even when the last preparation ran months later.
// A reassessment may need older sources from the event under review.
export function coverageWindow(tl: Calendar, reassess = false, now = new Date()) {
  const through = worldCutoff(tl.worldDay, tl.anchor, now);
  if (!through) throw Error("Invalid world date");
  const reach = new Map(
    tl.characters.map((c) => {
      const date = realDateOf(Math.min(c.reach, tl.worldDay), tl.anchor);
      return [c.id, date < through ? date : through] as const;
    }),
  );
  return {
    through,
    from: realDateOf(reassess ? -29 : 0, through),
    reach,
    anchor: tl.anchor,
    day: tl.worldDay,
  };
}
type Window = ReturnType<typeof coverageWindow>;
type Dates = Pick<BubbleEntry, "published_at" | "retrieved_at">;

function available(item: Dates, date: string) {
  const until = Date.parse(date + "T00:00:00Z") + 86400000;
  return (
    Date.parse(item.retrieved_at) < until &&
    (item.published_at === null || Date.parse(item.published_at) < until)
  );
}

export type Snapshot = {
  character_id: string;
  run_date: string;
  updated_at: string;
  items: Pick<
    BubbleEntry,
    "propose" | "version" | "source_id" | "item_id" | "published_at" | "retrieved_at"
  >[];
};

export function proposedCoverage(window: Window, snapshots: Snapshot[], paused: Set<string>) {
  return snapshots.flatMap((s) => {
    const through = window.reach.get(s.character_id);
    if (
      !through ||
      paused.has(s.character_id) ||
      s.run_date < window.from ||
      s.run_date > through ||
      !(Date.parse(s.updated_at) < Date.parse(through + "T00:00:00Z") + 86400000)
    )
      return [];
    return s.items
      .filter((e) => e.propose === true && available(e, s.run_date))
      .map(({ item_id, source_id, version }) => ({
        item_id,
        source_id,
        version,
        character_id: s.character_id,
      }));
  });
}

type Report = Dates & {
  id: string;
  version: number;
  source_id: string;
  title: string;
  content: string;
  knowledge_sources: { watch_character: string | null; watch_query: string | null; origin: string | null };
};

// A snapshot establishes availability for one character and one revision, never
// proof they read it. Only a dated discovery can bypass the routine delay.
export function readers(
  window: Window,
  report: Report,
  storyDate: string | null,
  cast: { id: string }[],
  links: (LinkRule & { character_id: string })[],
  proposals: ReturnType<typeof proposedCoverage>,
  discoveries: Pick<TlDiscovery, "character_id" | "item_id" | "day">[],
) {
  if (!available(report, window.through)) return [];
  const source = report.knowledge_sources;
  return cast
    .filter(({ id }) => {
      const mine = links.filter((l) => l.character_id === id);
      if (mine.length && mine.every((l) => l.purpose === "director_only")) return false;
      if (
        discoveries.some(
          (d) =>
            d.character_id === id &&
            d.item_id === report.id &&
            d.day <= window.day &&
            available(report, realDateOf(d.day, window.anchor)),
        )
      )
        return true;
      const through = window.reach.get(id);
      if (!through || !available(report, through)) return false;
      const uses = mine.map((l) =>
        l.from_beat ? "excluded" : eligibility(l, report, { story_date: storyDate, beat_id: null }, []).use,
      );
      if (uses.includes("in_world")) return true;
      if (source.watch_character && source.watch_character !== id) return false;
      // Individual interest feeds are stored in a background collection by default.
      // They need an actual proposed snapshot. Ordinary background links never suffice.
      const watch = source.watch_query || source.origin === "Followed by a character";
      if (!watch || (mine.length && !uses.includes("background"))) return false;
      return proposals.some(
        (p) =>
          p.character_id === id &&
          p.item_id === report.id &&
          p.source_id === report.source_id &&
          p.version === report.version,
      );
    })
    .map((c) => c.id);
}
