import { realDateOf } from "../knowledge/timeline";
import { releases, type Trend } from "./releases";
import { fmtValue, moods, moodWord } from "./score";
import { SERIES, SOURCES, THEME_LABEL, type Point, type Region, type Theme } from "./sources";

export type Observation = Point & {
  fetched_at: string;
  source_id?: string;
  first_recorded_at?: string;
  revised?: boolean;
};
export type Signal = {
  region: Region;
  theme: Theme;
  label: string;
  trend: Trend | null;
  level: string | null;
  sources: {
    publisher: string;
    url: string;
    detail: string;
    period: string;
    basis: "Published" | "Recorded";
    date: string;
    firstRecorded?: string;
  }[];
};
export type Backdrop = { through: string; regions: Region[]; signals: Signal[]; archiveOnly?: boolean };

export function worldCutoff(day: number, anchor: string | null, now: Date) {
  if (!anchor || !Number.isInteger(day) || day < 1 || realDateOf(1, anchor) !== anchor) return null;
  const world = realDateOf(day, anchor);
  const today = now.toISOString().slice(0, 10);
  return world < today ? world : today;
}

// Reuse Society's scoring only with observations retained as of this day. A
// monthly series can be revised years later, even if its period never changes.
export function backdrop(through: string, regions: Region[], points: Observation[]): Backdrop {
  const definitions = new Map(SERIES.map((s) => [s.id, s]));
  type Verified = Observation & { source: (typeof SOURCES)[keyof typeof SOURCES] };
  const bySeries = new Map<string, Verified[]>();
  const tomorrow = Date.parse(realDateOf(2, through) + "T00:00:00Z");
  for (const p of points) {
    const recorded = Date.parse(p.fetched_at);
    if (!(Date.parse(p.period) <= recorded && recorded < tomorrow) || !Number.isFinite(p.value)) continue;
    // Filter before scoring: a retired publisher must not affect a percentile,
    // a trend vote, or whether a dated archive finding is available.
    const definition = definitions.get(p.series);
    if (!definition) continue;
    const sourceId = p.source_id ?? definition.source;
    if (!Object.hasOwn(SOURCES, sourceId)) continue;
    const source = SOURCES[sourceId as keyof typeof SOURCES];
    if (!source?.page || source.region !== definition.region) continue;
    const series = bySeries.get(p.series) ?? [];
    series.push({ ...p, source });
    bySeries.set(p.series, series);
  }

  // Never carry an old monthly reading indefinitely or call a gap a monthly change.
  const maxAgeDays = 92;
  const oldest = realDateOf(1 - maxAgeDays, through);
  for (const [id, series] of bySeries) {
    series.sort((a, b) => a.period.localeCompare(b.period));
    if (series.at(-1)!.period < oldest) bySeries.delete(id);
  }

  const signals = moods(bySeries, regions).map<Signal>((m) => {
    const { region, theme } = m;
    const label = THEME_LABEL[theme];
    const archived = releases
      .filter(
        (r) =>
          r.region === region &&
          r.findings[theme] &&
          r.published <= through &&
          r.period <= through &&
          r.period >= oldest,
      )
      .sort((a, b) => b.published.localeCompare(a.published))[0];
    if (
      archived &&
      (!m.latestPeriod ||
        archived.period > m.latestPeriod ||
        (archived.period === m.latestPeriod && m.score === null))
    ) {
      const [trend, detail] = archived.findings[theme]!;
      const { publisher, url, period, published } = archived;
      return {
        region,
        theme,
        label,
        trend,
        level: null,
        sources: [{ publisher, url, period, detail, basis: "Published", date: published }],
      };
    }

    const changes: Trend[] = [];
    const sources = m.readings.flatMap<Signal["sources"][number]>((r) => {
      if (!r.latest || (m.score !== null && r.score === null)) return [];
      const points = bySeries.get(r.series.id)!;
      const latest = points.at(-1)!;
      const month = new Date(latest.period + "T00:00:00Z");
      month.setUTCMonth(month.getUTCMonth() - 1);
      if (r.change && points.at(-2)?.period === month.toISOString().slice(0, 10)) changes.push(r.change);
      const { source } = latest;
      const first = Date.parse(latest.first_recorded_at ?? "");
      if (latest.revised && !(first <= Date.parse(latest.fetched_at))) throw Error("Invalid survey revision");
      return [
        {
          publisher: source.short,
          url: source.page,
          period: latest.period,
          detail: r.series.label + " · " + fmtValue(r.series, latest.value),
          basis: "Recorded",
          date: new Date(latest.fetched_at).toISOString().slice(0, 10),
          firstRecorded: latest.revised ? new Date(first).toISOString().slice(0, 10) : undefined,
        },
      ];
    });
    const up = changes.filter((x) => x === "better").length;
    const down = changes.filter((x) => x === "worse").length;
    let trend: Trend | null = null;
    if (up !== down) trend = up > down ? "better" : "worse";
    else if (changes.length) trend = up ? "mixed" : "steady";
    const level = m.score === null ? null : moodWord(m.score) + " · " + m.score.toFixed(1) + " / 10";
    return { region, theme, label, trend, level, sources };
  });
  return { through, regions, signals };
}
