import "server-only";
import { levelAt } from "@/lib/characters/concerns";
import { activeValues, type Beat } from "@/lib/characters/room";
import { readPerspectives } from "@/lib/characters/perspective-data";
import { perspectivesAt, predictions, startingMemory } from "@/lib/characters/perspectives";
import { realDateOf } from "@/lib/knowledge/timeline";
import type { ReportPair } from "@/lib/rehearsal/judge-batches";
import { relationshipPolicy, type FrameRow } from "@/lib/rehearsal/frames";
import { openingPolicy, type MoveRow } from "@/lib/rehearsal/opening-moves";
import { makeSeed, type Raw } from "@/lib/rehearsal/sources";
import type { supabaseService } from "@/lib/supabase/server";
import { DAYS, type Actor, type Seed } from "@/lib/rehearsal/types";
import type { Region } from "@/lib/society/sources";
import { type readInputs, loadScheduledBriefingInputs, pages } from "../inputs";
import { loadSurveys } from "./surveys";
import { readRoutePolicy, scheduledRoutes } from "./route-setting";

type Temperament = {
  character_id: string;
  stress: number;
  happiness: number;
  recovery: number;
  threshold: number;
};
type Priority = Omit<Beat, "details"> & { character_id: string };

// Called only for a claimed schedule, not a client-supplied seed. The private
// cursor moves the evidence window. It never moves the approved film clock.
export async function loadScheduledSeed(
  db: ReturnType<typeof supabaseService>, project: string, opening: number, today: string, cursor = opening,
  prior?: Seed["reportReach"],
): Promise<Seed> {
  if (!project || !Number.isSafeInteger(opening) || opening < 1 || !Number.isSafeInteger(cursor) || cursor < opening ||
      !/^\d{4}-\d{2}-\d{2}$/.test(today) || !Number.isFinite(Date.parse(today)) ||
      new Date(today).toISOString().slice(0, 10) !== today) throw Error("Invalid rehearsal window");
  const [inputs, policy] = await Promise.all([
    loadScheduledBriefingInputs(db, project, opening),
    readRoutePolicy(() => db.from("rehearsal_route_policy").select("current_enabled,enabled,version,schedule_version")
      .eq("project_id", project).maybeSingle()),
  ]);
  const seed = await readSeed(project, inputs, {
    cursor, today, prior: prior?.day === cursor - 1 ? prior : undefined,
  });
  return { ...seed, ...scheduledRoutes(policy) };
}

export async function readSeed(
  project: string,
  inputs: Awaited<ReturnType<typeof readInputs>>,
  options: { inspect?: (pair: ReportPair) => void } | { cursor: number; today: string; prior?: Seed["reportReach"] },
): Promise<Seed> {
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
  } = inputs;
  const anchor = date ?? null;
  const scheduled = "cursor" in options;
  const cursor = scheduled ? options.cursor : day;
  const startDay = scheduled ? options.prior?.start ?? cursor : day;
  const today = scheduled ? options.today : new Date().toISOString().slice(0, 10);
  const ids = new Set(cast.filter((p) => p.mood).map((p) => p.id));
  const [settings, profiles, priorities, rules, readings, directions, frames] = await Promise.all([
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
    // Only permission-checked choices are loaded. Private rules and knowledge
    // never enter the replay, another character's context or the saved seed.
    db.from("approved_character_moves").select("project_id,character_id,day,moves")
      .eq("project_id", project).eq("day", day).limit(1000),
    db.from("approved_relationship_frames")
      .select("project_id,kind,revision,hub_id,other_id,hub_revision,other_revision,concern_id,policy")
      .eq("project_id", project).limit(3),
  ]);

  // A partial interactive review can warn its director. A scheduled job must
  // never commit lessons from failed reads. A held migration returns undefined.
  if (scheduled && (settings.error || readings === null)) throw Error("Incomplete rehearsal inputs");
  const unavailable = directions.error && ["42P01", "PGRST205"].includes(directions.error.code);
  if (!unavailable && (directions.error || !directions.data || directions.data.length >= 1000))
    throw Error("Incomplete opening moves");
  // A pre-migration installation can keep running the old policy. A failed
  // read on a configured installation must not silently erase a relationship.
  const missingFrames = frames.error && ["42P01", "PGRST205"].includes(frames.error.code);
  if (!missingFrames && (frames.error || !frames.data || frames.data.length > 2))
    throw Error("Incomplete relationship frames");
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
    // A quiet day may reduce a concern to zero. Leave the approved opening
    // perspective intact so ordinary decay cannot look like an edit to the
    // cast and reset everyone's learned history. The engine still excludes
    // zero-intensity concerns from fresh actions.
    const activeConcerns = open.filter((c) => levelAt(c.last, c.root.fade ?? 0, startDay) > 0);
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
        scored: cursor === day && scored.has(id),
        expectations: predictions(personal),
        views: [...views.values()],
        concerns: open.map(({ root, title, kind, test, last, history }) => {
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
            intensity: levelAt(last, root.fade ?? 0, cursor),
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
  const first = anchor && realDateOf(cursor - (actors.some((a) => a.role === "protagonist") ? 1 : 0), anchor);
  const last = anchor && realDateOf(scheduled ? cursor : cursor + DAYS - 1, anchor);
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
    loadSurveys(db, anchor, cursor, end, regions).catch(() => null),
  ]);
  if (scheduled && !surveys) throw Error("Incomplete rehearsal surveys");
  // Do not combine observations across a change of day or a loss of access.
  const [clock, caps] = await Promise.all([
    db.from("sim_settings").select("clock_day,buffer_anchor").eq("project_id", project).maybeSingle(),
    scheduled ? null : db.rpc("my_project_capabilities", { p_project: project }),
  ]);
  if (
    (!scheduled && (!caps || caps.error || !caps.data?.member || !caps.data.can_review || !caps.data.can_approve_canonical)) ||
    clock.error ||
    (clock.data?.clock_day ?? 0) + 1 !== day ||
    clock.data?.buffer_anchor !== inputs.storedAnchor
  )
    throw Error("Rehearsal changed");
  const seed = makeSeed(
    {
      day: cursor,
      anchor,
      today,
      regions: surveys ? regions : [],
      actors,
      desk: scheduled ? { ...desk, day: cursor, links: desk.links.filter(l => l.day <= day) } : desk,
      influences: active,
      snapshots,
      prices,
      rules,
      surveys: surveys ?? {},
      ...(scheduled && { schedule: { prior: options.prior } }),
    },
    scheduled ? undefined : options.inspect,
  );
  const relationships = relationshipPolicy(project, seed.actors, (frames.data ?? []) as FrameRow[]);
  return {
    ...seed,
    ...(relationships && { relationships }),
    intentPolicy: openingPolicy(project, day, seed.actors, (directions.data ?? []) as MoveRow[]),
    emotionalFeedback: true,
    relationshipLearning: true,
    interpretSilence: true,
    ...(readings === null && { perspectivesUnavailable: true }),
  };
}
