import { backdrop, type Observation } from "@/lib/society/backdrop";
import { SERIES, type Region } from "@/lib/society/sources";
import { realDateOf } from "@/lib/knowledge/timeline";
import { DAYS, type Survey } from "@/lib/rehearsal/types";
import type { supabaseServer } from "@/lib/supabase/server";

type Revision = Pick<Observation, "series" | "period" | "value" | "source_id"> & { recorded_at: string };
type Db = Awaited<ReturnType<typeof supabaseServer>>;

// Reconstruct each day's vintage before measuring a trend. Using the final
// snapshot and filtering by date would silently lose earlier revisions.
export function surveyCalendar(first: string, last: string, regions: Region[], revisions: Revision[]) {
  const calendar: Record<string, Survey[]> = {};
  const points = new Map<string, Observation>();
  let i = 0;
  for (let through = first; through <= last; through = realDateOf(2, through)) {
    const end = Date.parse(through + "T00:00:00Z") + 86400000;
    while (i < revisions.length && Date.parse(revisions[i].recorded_at) < end) {
      const { recorded_at, ...r } = revisions[i++];
      if (!(Date.parse(r.period) <= Date.parse(recorded_at))) continue;
      const key = r.series + "/" + r.period;
      points.set(key, { ...r, fetched_at: recorded_at });
    }
    const since = String(Number(through.slice(0, 4)) - 10) + "-01-01";
    const current = [...points.values()].filter((p) => p.period >= since);
    calendar[through] = backdrop(through, regions, current).signals.flatMap<Survey>((s) => {
      if (!s.sources.length || (s.trend !== "better" && s.trend !== "worse")) return [];
      return [
        {
          region: s.region,
          theme: s.theme,
          trend: s.trend,
          date: s.sources
            .map((x) => x.date)
            .sort()
            .at(-1)!,
          source: [...new Set(s.sources.map((x) => x.publisher))].join(", "),
        },
      ];
    });
  }
  return calendar;
}

export async function loadSurveys(
  db: Db,
  anchor: string | null,
  day: number,
  today: string,
  regions: Region[],
) {
  if (!anchor || !regions.length) return {};
  const first = realDateOf(day - 1, anchor);
  const last = [realDateOf(day + DAYS - 1, anchor), today].sort()[0];
  if (first > last) return {};
  const ids = SERIES.filter((s) => regions.includes(s.region)).map((s) => s.id);
  const revisions: Revision[] = [];
  for (let from = 0; ; from += 500) {
    const { data, error } = await db
      .from("society_point_revisions")
      .select("series,period,value,source_id,recorded_at")
      .in("series", ids)
      .gte("period", String(Number(first.slice(0, 4)) - 10) + "-01-01")
      .lt("recorded_at", realDateOf(2, last) + "T00:00:00Z")
      .order("recorded_at")
      .order("id")
      .range(from, from + 499);
    if (error || !data) throw Error("Survey history unavailable");
    revisions.push(...data);
    if (data.length < 500) break;
  }
  return surveyCalendar(first, last, regions, revisions);
}
