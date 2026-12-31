import "server-only";
import { readRoutePolicy, routeSetting, type RouteSetting } from "./route-setting";
import type { DailyResult } from "@/lib/rehearsal/daily";
import { dailySetupIssue, type SetupIssue } from "@/lib/rehearsal/daily-setup";
import { aiConfigured } from "@/lib/ai/configured";
import { readingReadiness, trialDates } from "@/lib/rehearsal/reading-status";
import { supabaseServer } from "@/lib/supabase/server";

type Schedule = { enabled: boolean; version: number; generation: string | null };
type Summary = DailyResult["summary"];
type Run = {
  id: string;
  day: number;
  run_date: string;
  status: "running" | "failed" | "complete";
  started_at: string;
  generation: string;
  error: string | null;
};

export type DailyData = {
  setupIssue: SetupIssue;
  routes: RouteSetting | null;
  readingStatus: string;
  trialDates: string | null | undefined;
  enabled: boolean;
  version: number;
  paused: boolean;
  latest?: Run;
  history: Run[];
  recap?: { id: string; generation?: string; day: number; date: string; summary: Summary };
  today: string;
  expired: boolean;
};

export function isDailyRunId(value: unknown): value is string {
  return typeof value === "string" && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value);
}

// A saved run belongs to its original generation, even after a fresh start.
// Never replace a missing snapshot with a simulation from today's inputs.
export async function loadSavedDaily(project: string, id: unknown) {
  if (!isDailyRunId(id)) return null;
  try {
    const db = await supabaseServer();
    const { data, error } = await db.from("rehearsal_runs")
      .select("id,generation,day,opening,run_date,beat_version,result")
      .eq("project_id", project).eq("id", id).eq("status", "complete").maybeSingle();
    const result = data?.result as DailyResult | undefined;
    if (error || !data || result?.v !== 1 || result.project !== project ||
        result.id !== data.id || result.generation !== data.generation || result.day !== data.day ||
        result.opening !== data.opening || result.runDate !== data.run_date ||
        !result.seed?.actors?.length || !result.run?.steps?.length || !Array.isArray(result.run.scenes)) return null;
    // The source matching index belongs only to the next worker.
    delete result.seed.reportReach;
    return { result, beatVersion: data.beat_version as number };
  } catch {
    return null;
  }
}

// A missing or slow status RPC cannot hide the saved rehearsal or history.
async function readingCheck(db: Awaited<ReturnType<typeof supabaseServer>>, project: string,
  name: "rehearsal_reading_status" | "rehearsal_reading_window"): Promise<unknown> {
  try {
    const { data, error } = await db.rpc(name, { p_project: project })
      .abortSignal(AbortSignal.timeout(2_000)).retry(false);
    return error ? undefined : data;
  } catch {
    return undefined;
  }
}

// Director RLS applies to the table reads. History needs no replay payload or worker lease.
export async function loadDaily(project: string): Promise<DailyData | null> {
  try {
    const db = await supabaseServer();
    const [schedule, clock, routes, runs, readings, window] = await Promise.all([
      db.from("rehearsal_schedules").select("enabled,version,generation").eq("project_id", project).maybeSingle(),
      db.from("sim_settings").select("paused").eq("project_id", project).maybeSingle(),
      readRoutePolicy(() => db.from("rehearsal_route_policy").select("current_enabled,enabled,version,schedule_version")
        .eq("project_id", project).maybeSingle()),
      db.from("rehearsal_runs").select(
        "id,day,run_date,status,started_at,generation,error,summary:result->summary,route_on:result->seed->routeLearning,seedDay:result->seed->day,frameVersion:result->seed->relationships->version")
        .eq("project_id", project).order("run_date", { ascending: false }).order("started_at", { ascending: false }).limit(12),
      readingCheck(db, project, "rehearsal_reading_status"),
      readingCheck(db, project, "rehearsal_reading_window"),
    ]);
    if (schedule.error || clock.error || runs.error || !runs.data) return null;
    const { enabled, version, generation } = (schedule.data as Schedule | null) ?? { enabled: false, version: 0, generation: null };
    const rows = runs.data as (Run & { summary: Summary | null; route_on: boolean | null; seedDay: number | null; frameVersion: number | null })[];
    const history = rows.map(({ summary, route_on, seedDay, frameVersion, ...row }) => row);
    const latest = history.find(r => r.generation === generation);
    const last = rows.find(r => r.generation === generation && r.status === "complete");
    // Older unframed runs could not have asked for readings. For older framed
    // runs only the full Watch timeline can establish the source of each line.
    const morning = last?.summary?.morning;
    if (morning && !morning.characterReadings && last?.seedDay && last.frameVersion === null)
      morning.characterReadings = { model: 0, builtIn: 0, reasons: ["unframed"] };
    const now = new Date();
    const setupIssue = dailySetupIssue(process.env);
    const hasTrial = readings === "trial_pending" || readings === "trial_expired";
    const dates = trialDates(window, version);
    return {
      setupIssue,
      routes: routeSetting(routes, version, last ? last.route_on === true : undefined),
      trialDates: dates === null && hasTrial ? undefined : dates,
      readingStatus: readingReadiness(!enabled ? "schedule_off" : clock.data?.paused ? "paused" : readings,
        !setupIssue, aiConfigured()),
      enabled, version, history, latest, paused: clock.data?.paused === true,
      today: now.toISOString().slice(0, 10),
      expired: !!latest && latest.status === "running" && now.getTime() - Date.parse(latest.started_at) >= 600_000,
      recap: last?.summary ? { id: last.id, generation: last.generation, day: last.day, date: last.run_date, summary: last.summary } : undefined,
    };
  } catch {
    return null;
  }
}
