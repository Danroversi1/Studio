import "server-only";
import type { DailyResult } from "@/lib/rehearsal/daily";
import { dailySetupIssue, type SetupIssue } from "@/lib/rehearsal/daily-setup";
import { aiConfigured } from "@/lib/ai/configured";
import { readingReadiness } from "@/lib/rehearsal/reading-status";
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
  readingStatus: string;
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

// A missing or slow status RPC cannot hide the saved rehearsal or history.
async function readiness(db: Awaited<ReturnType<typeof supabaseServer>>, project: string) {
  try {
    const { data, error } = await db.rpc("rehearsal_reading_status", { p_project: project })
      .abortSignal(AbortSignal.timeout(2_000)).retry(false);
    return error ? null : data;
  } catch {
    return null;
  }
}

// Director RLS applies to the table reads. History needs no replay payload or worker lease.
export async function loadDaily(project: string): Promise<DailyData | null> {
  try {
    const db = await supabaseServer();
    const [schedule, clock, runs, readings] = await Promise.all([
      db.from("rehearsal_schedules").select("enabled,version,generation").eq("project_id", project).maybeSingle(),
      db.from("sim_settings").select("paused").eq("project_id", project).maybeSingle(),
      db.from("rehearsal_runs").select(
        "id,day,run_date,status,started_at,generation,error,summary:result->summary,seedDay:result->seed->day,frameVersion:result->seed->relationships->version")
        .eq("project_id", project).order("run_date", { ascending: false }).order("started_at", { ascending: false }).limit(12),
      readiness(db, project),
    ]);
    if (schedule.error || clock.error || runs.error || !runs.data) return null;
    const { enabled, version, generation } = (schedule.data as Schedule | null) ?? { enabled: false, version: 0, generation: null };
    const rows = runs.data as (Run & { summary: Summary | null; seedDay: number | null; frameVersion: number | null })[];
    const history = rows.map(({ summary, seedDay, frameVersion, ...row }) => row);
    const latest = history.find(r => r.generation === generation);
    const last = rows.find(r => r.generation === generation && r.status === "complete");
    // Older unframed runs could not have asked for readings. For older framed
    // runs only the full Watch timeline can establish the source of each line.
    const morning = last?.summary?.morning;
    if (morning && !morning.characterReadings && last?.seedDay && last.frameVersion === null)
      morning.characterReadings = { model: 0, builtIn: 0, reasons: ["unframed"] };
    const now = new Date();
    const setupIssue = dailySetupIssue(process.env);
    return {
      setupIssue,
      readingStatus: readingReadiness(!enabled ? "schedule_off" : clock.data?.paused ? "paused" : readings,
        !setupIssue, aiConfigured()),
      enabled, version, history, latest, paused: clock.data?.paused === true,
      today: now.toISOString().slice(0, 10),
      expired: !!latest && latest.status === "running" && now.getTime() - Date.parse(latest.started_at) >= 600_000,
      recap: last?.summary ? { id: last.id, day: last.day, date: last.run_date, summary: last.summary } : undefined,
    };
  } catch {
    return null;
  }
}
