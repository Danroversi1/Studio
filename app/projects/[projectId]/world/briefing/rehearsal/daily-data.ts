import "server-only";
import { readRoutePolicy, routeSetting, type RouteSetting } from "./route-setting";
import type { DailyResult } from "@/lib/rehearsal/daily";
import { dailySetupIssue, type SetupIssue } from "@/lib/rehearsal/daily-setup";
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
  enabled: boolean;
  version: number;
  paused: boolean;
  latest?: Run;
  history: Run[];
  recap?: { id: string; day: number; date: string; summary: Summary };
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

// Director RLS applies to these reads. History needs no replay payload or worker lease.
export async function loadDaily(project: string): Promise<DailyData | null> {
  try {
    const db = await supabaseServer();
    const [schedule, clock, routes, runs] = await Promise.all([
      db.from("rehearsal_schedules").select("enabled,version,generation").eq("project_id", project).maybeSingle(),
      db.from("sim_settings").select("paused").eq("project_id", project).maybeSingle(),
      readRoutePolicy(() => db.from("rehearsal_route_policy").select("current_enabled,enabled,version,schedule_version")
        .eq("project_id", project).maybeSingle()),
      db.from("rehearsal_runs").select("id,day,run_date,status,started_at,generation,error,summary:result->summary,route_on:result->seed->routeLearning")
        .eq("project_id", project).order("run_date", { ascending: false }).order("started_at", { ascending: false }).limit(12),
    ]);
    if (schedule.error || clock.error || runs.error || !runs.data) return null;
    const { enabled, version, generation } = (schedule.data as Schedule | null) ?? { enabled: false, version: 0, generation: null };
    const rows = runs.data as (Run & { summary: Summary | null; route_on: boolean | null })[];
    const history = rows.map(({ summary, route_on, ...row }) => row);
    const latest = history.find(r => r.generation === generation);
    const last = rows.find(r => r.generation === generation && r.status === "complete");
    const now = new Date();
    return {
      setupIssue: dailySetupIssue(process.env),
      routes: routeSetting(routes, version, last ? last.route_on === true : undefined),
      enabled, version, history, latest, paused: clock.data?.paused === true,
      today: now.toISOString().slice(0, 10),
      expired: !!latest && latest.status === "running" && now.getTime() - Date.parse(latest.started_at) >= 600_000,
      recap: last?.summary ? { id: last.id, day: last.day, date: last.run_date, summary: last.summary } : undefined,
    };
  } catch {
    return null;
  }
}
