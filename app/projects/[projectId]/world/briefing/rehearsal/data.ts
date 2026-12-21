import "server-only";
import { activeValues, type Beat } from "@/lib/characters/room";
import { readPerspectives } from "@/lib/characters/perspective-data";
import { perspectivesAt, predictions, startingMemory } from "@/lib/characters/perspectives";
import { realDateOf } from "@/lib/knowledge/timeline";
import { reviewBatches, type ReportPair } from "@/lib/rehearsal/judge-batches";
import { makeSeed, type Raw } from "@/lib/rehearsal/sources";
import type { SavedBeats } from "@/lib/rehearsal/director-beats";
import { supabaseServer } from "@/lib/supabase/server";
import { DAYS, type Actor, type Seed } from "@/lib/rehearsal/types";
import type { Region } from "@/lib/society/sources";
import { loadBriefingInputs, pages } from "../data";
import { loadSurveys } from "./surveys";

type Temperament = {
  character_id: string;
  stress: number;
  happiness: number;
  recovery: number;
  threshold: number;
};
type Priority = Omit<Beat, "details"> & { character_id: string };

// Read the same approved ledger as the Daily Briefing, through the open day only.
// Only the dated outside coverage can advance during a rehearsal.
export async function loadSeed(project: string, inspect?: (pair: ReportPair) => void): Promise<Seed> {
  const {
    db,
    desk,
    day,
    anchor: date,
    cast,
    arcs,
    initial,
    changes,
    influences,
  } = await loadBriefingInputs(project);
  const anchor = date ?? null;
  const today = new Date().toISOString().slice(0, 10);
  const ids = new Set(cast.filter((p) => p.mood).map((p) => p.id));
  const [settings, profiles, priorities, rules, readings] = await Promise.all([
    db.from("bubble_settings").select("society_regions").eq("project_id", project).maybeSingle(),
    pages<Temperament>((from, to) =>
      db
        .from("character_temperaments")
        .select("character_id,stress,happiness,recovery,threshold")
        .eq("project_id", project)
        .lte("day", day)
        .order("character_id")
        .order("version", { ascending: false })
        .range(from, to),
    ),
    pages<Priority>((from, to) =>
      db
        .from("character_beats")
        .select("id,character_id,parent_id,day,kind,body")
        .eq("project_id", project)
        .lte("day", day)
        .in("kind", ["Commitment", "Transformation", "Stake"])
        .is("withdrawn_at", null)
        .order("day")
        .order("seq")
        .range(from, to),
    ),
    pages<Raw["rules"][number]>((from, to) =>
      db
        .from("sim_rules")
        .select("character_id,when_text,stress,happiness")
        .eq("project_id", project)
        .eq("family", "character")
        .eq("enabled", true)
        .lte("effective_day", day)
        .is("archived_at", null)
        .order("id")
        .range(from, to),
    ),
    readPerspectives(db, project, day).catch(() => null),
  ]);

  const configured: string[] = settings.error ? [] : (settings.data?.society_regions ?? ["US", "EU"]);
  const regions = (["US", "EU"] as Region[]).filter((r) => configured.includes(r));
  const scored = new Set(changes.filter((c) => c.day === day).map((c) => c.character_id));
  arcs.sort((a, b) => a.day - b.day || a.seq - b.seq);
  const actors: Actor[] = cast.flatMap(({ id, name, role, mood, open }) => {
    if (!mood || !role) return [];
    const profile = profiles.find((p) => p.character_id === id);
    const start = initial.find((p) => p.character_id === id);
    const mine = priorities.filter((b) => b.character_id === id);
    // We follow an explicit stake link. Neither weight nor private wording selects an unrelated motive.
    const commitments = activeValues(
      mine.map((b) => ({ ...b, details: {} })),
      day,
    );
    // Only active aims in this opening carry into a trial. A private prediction
    // supplies no connection between actors and no motive to the other side.
    const activeConcerns = open.filter((c) => c.intensity > 0);
    const personal = perspectivesAt(
      { project, character: id },
      day,
      activeConcerns.flatMap((c) => c.history),
      readings ?? [],
      ids,
    );
    const views = new Map<string, Actor["views"][number]>();
    for (const arc of arcs) {
      if (arc.speaker === id && ids.has(arc.partner))
        views.set(arc.partner, { partner: arc.partner, trust: arc.trust, respect: arc.respect });
    }
    return [
      {
        id,
        name,
        role,
        stress: mood.stress,
        happiness: mood.happiness,
        restStress: profile?.stress ?? start?.start_stress ?? 0,
        restHappiness: profile?.happiness ?? start?.start_happiness ?? 0,
        rate: profile?.recovery ?? 20,
        threshold: profile?.threshold ?? 60,
        scored: scored.has(id),
        expectations: predictions(personal),
        views: [...views.values()],
        concerns: open.map(({ root, title, kind, test, intensity, history }) => {
          const stake = mine.find((b) => b.kind === "Stake" && b.id === root.stake_id);
          const commitment = commitments.find((b) => b.id === stake?.parent_id);
          const used = history.flatMap((e) => {
            const key = /^\[((?:news|market):[^\]\s]+)\] /.exec(e.note)?.[1];
            return key ? [key] : [];
          });
          return {
            id: root.id,
            title,
            kind,
            test,
            intensity,
            fade: root.fade ?? 0,
            memory: startingMemory(personal, history),
            stake: stake?.id,
            commitment: commitment?.body,
            used,
          };
        }),
      },
    ];
  });
  const roots = new Set(actors.flatMap((a) => a.concerns.map((c) => c.id)));
  const linked = new Set(actors.flatMap((a) => a.concerns.map((c) => c.stake)));
  const local = new Set(desk.markets.filter((m) => m.local && !m.paused).map((m) => m.id));
  const active = influences.filter((l) => local.has(l.series_id) && roots.has(l.root_id));
  const series = new Set([
    ...active.map((l) => l.series_id),
    ...desk.links
      .filter((l) => l.relation !== "context" && linked.has(l.stake_id) && local.has(l.series_id))
      .map((l) => l.series_id),
  ]);

  // Include the protagonist's one-day delay, six prior report dates and the previous close.
  const first = anchor && realDateOf(day - (actors.some((a) => a.role === "protagonist") ? 1 : 0), anchor);
  const last = anchor && realDateOf(day + DAYS - 1, anchor);
  const end = last && last < today ? last : today;
  const [snapshots, prices, surveys] = await Promise.all([
    first && ids.size && first <= end
      ? pages<Raw["snapshots"][number]>((from, to) =>
          db
            .from("bubble_snapshots")
            .select("character_id,run_date,updated_at,items")
            .eq("project_id", project)
            .in("character_id", [...ids])
            .gte("run_date", realDateOf(-5, first))
            .lte("run_date", end)
            .order("run_date")
            .order("character_id")
            .range(from, to),
        )
      : [],
    first && series.size && first <= end
      ? pages<Raw["prices"][number]>((from, to) =>
          db
            .from("ticker_points")
            .select("series_id,day,value,fetched_at")
            .eq("project_id", project)
            .in("series_id", [...series])
            .gte("day", realDateOf(0, first))
            .lte("day", end)
            .order("day")
            .order("series_id")
            .range(from, to),
        )
      : [],
    loadSurveys(db, anchor, day, today, regions).catch(() => null),
  ]);
  // Do not combine observations across a change of day or a loss of access.
  const [clock, caps] = await Promise.all([
    db.from("sim_settings").select("clock_day,buffer_anchor").eq("project_id", project).maybeSingle(),
    db.rpc("my_project_capabilities", { p_project: project }),
  ]);
  if (
    caps.error ||
    !caps.data?.member ||
    !caps.data.can_review ||
    !caps.data.can_approve_canonical ||
    clock.error ||
    (clock.data?.clock_day ?? 0) + 1 !== day ||
    (clock.data?.buffer_anchor && clock.data.buffer_anchor !== anchor)
  )
    throw Error("Rehearsal changed");
  const seed = makeSeed(
    {
      day,
      anchor,
      today,
      regions: surveys ? regions : [],
      actors,
      desk,
      influences: active,
      snapshots,
      prices,
      rules,
      surveys: surveys ?? {},
    },
    inspect,
  );
  return {
    ...seed,
    emotionalFeedback: true,
    relationshipLearning: true,
    interpretSilence: true,
    ...(readings === null && { perspectivesUnavailable: true }),
  };
}

// Never attach hypothetical inputs to the seed used by other features or by
// the comparison run. Only the director rehearsal page loads this collection.
async function savedBeats(project: string, day: number) {
  const db = await supabaseServer();
  const { data, error } = await db.from("rehearsal_beats").select("start_day,version,beats")
    .eq("project_id", project).lte("start_day", day).order("start_day", { ascending: false }).limit(11);
  if (error || !data) throw Error("Rehearsal events unavailable");
  const sets = data as (SavedBeats & { start_day: number })[];
  return {
    current: sets.find(s => s.start_day === day) ?? { version: 0, beats: [] },
    past: sets.filter(s => s.start_day < day && s.beats.length).slice(0, 10),
  };
}

export async function loadReview(project: string) {
  const pairs: ReportPair[] = [];
  const seed = await loadSeed(project, (pair) => pairs.push(pair));
  const saved = await savedBeats(project, seed.day).catch(() => null);
  return { seed, saved, batches: reviewBatches(project, seed.day, pairs) };
}
