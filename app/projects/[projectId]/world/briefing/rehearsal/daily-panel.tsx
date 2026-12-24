"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { updateDaily } from "./daily-actions";
import { saveRouteSetting } from "./route-actions";
import { DAYS } from "@/lib/rehearsal/types";
import { setupWarning } from "@/lib/rehearsal/daily-setup";
import { MorningBrief } from "./morning-brief";
import { storyBranch } from "@/lib/rehearsal/story-view";
import { StoryStamp } from "./story-time";
import type { DailyData } from "./daily-data";

function Observations({ title, lines, empty }: { title: string; lines: string[]; empty: string }) {
  return (
    <div className="grid content-start gap-1">
      <h3 className="font-medium">{title}</h3>
      {lines.length ? <ul className="grid gap-1 text-soft">
        {lines.map((line, index) => <li key={index}>{line}</li>)}
      </ul> : <p className="help">{empty}</p>}
    </div>
  );
}

export function LessonSummary({ day, summary }: Pick<NonNullable<DailyData["recap"]>, "day" | "summary">) {
  return (
    <>
      {summary.note && !summary.morning && <p className="text-warn">{summary.note}</p>}
      <details>
        <summary className="cursor-pointer">Recent lessons carried in ({summary.carried.length}) · Learned on Day {day} ({summary.learned.length})</summary>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <Observations title="Carried in · up to three recent observations per person" lines={summary.carried} empty="No earlier lessons carried into this day." />
          <Observations title="New observations" lines={summary.learned} empty="No new lessons on this day." />
        </div>
        {summary.actions.length > 0 && <div className="mt-4">
          <Observations title="Cast actions" lines={summary.actions} empty="" />
        </div>}
      </details>
    </>
  );
}

export function DailyPanel({ project, data, opening }: { project: string; opening?: number; data: DailyData | null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [confirmation, setConfirmation] = useState<number>();
  const [message, setMessage] = useState<Awaited<ReturnType<typeof updateDaily>>>();
  if (!data) return <p className="help">Daily preparation is unavailable. You can still explore the rehearsal.</p>;
  const { enabled, version, routes, paused, latest, recap, history, expired, today, trialDates } = data;
  const manual = trialDates === null;
  const ended = !enabled && !!trialDates;
  const warning = setupWarning(data.setupIssue, "enable");
  const canPrepare = !setupWarning(data.setupIssue, "prepare");
  const state = !enabled ? "Off" : paused ? "Paused with the world" : warning ? "On" : "On · Daily lessons";
  const done = latest?.run_date === today && latest.status === "complete";
  const active = latest?.status === "running" && !expired;
  const failed = latest?.status === "failed" || expired;
  const next = opening && Math.max(opening, (recap?.day ?? 0) + 1);
  const link = (id: string) => `/projects/${project}/world/briefing/rehearsal?run=${id}`;
  function send(command: Parameters<typeof updateDaily>[2]) {
    if (pending) return;
    setConfirmation(undefined);
    setMessage(undefined);
    start(async () => {
      try {
        setMessage(await updateDaily(project, version, command));
      } catch {
        setMessage({ error: "Connection lost. Refresh before trying again." });
      }
    });
  }
  return (
    <>
      {recap?.summary.morning && <MorningBrief brief={recap.summary.morning} day={recap.day} date={recap.date}
        branch={storyBranch(recap.id)} note={recap.summary.note} watch={link(recap.id)} />}
      <section aria-labelledby="daily-title" aria-busy={pending}
        className="panel grid min-w-0 gap-3 p-5 text-sm sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="display text-3xl" id="daily-title">Daily rehearsal</h2>
            <p className="eyebrow">{state} · {warning ? "Setup needed" : "10:17 UTC"}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {manual && enabled && canPrepare && !paused && !done && !active && (
              <button type="button" className="btn-primary" disabled={pending} onClick={() => send("prepare")}>
                {failed && latest?.run_date === today ? "Retry today" : "Prepare now"}
              </button>
            )}
            {(enabled || manual) && <button type="button" className={enabled ? "btn" : "btn-primary"} disabled={pending || (!enabled && !!warning)}
              aria-describedby={warning ? "daily-setup" : undefined}
              onClick={() => send(enabled ? "disable" : "enable")}>
              {enabled ? "Turn off" : "Turn on daily rehearsals"}
            </button>}
          </div>
        </div>
        {trialDates ? (
          <div className="grid gap-1">
            <p className="font-medium">Seven mornings · {trialDates} · New York</p>
            {ended ? <p className="text-soft">Trial closed. Choose Start fresh below before scheduling ordinary rehearsals.</p>
              : <p className="text-soft">Scheduled readings only · Up to 4¢ per morning and 28¢ total.</p>}
          </div>
        ) : !manual && (
          <p className="text-warn">Trial dates unavailable. Refresh status to check which controls apply.</p>
        )}
        <p className="text-soft" role="status">Scheduled character readings · {data.readingStatus}</p>
        {warning ? (
          <div className="grid gap-2">
            <p id="daily-setup" className="text-warn" role="status">{warning}</p>
            <details className="help">
              <summary className="cursor-pointer">Deployment settings</summary>
              <p className="mt-1 break-words">Check {data.setupIssue === "worker"
                ? "NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY"
                : "CRON_SECRET"} in the server environment. Redeploy after changes, then refresh the status.</p>
            </details>
          </div>
        ) : (
          <p className="help">Studio prepares one private day each morning and carries each character’s lessons into the next run.
            The film stays on its open day. Nothing is approved.
            {manual && " Only scheduled runs can request paid readings, with separate authorization for this schedule and a daily allowance. Manual runs use built-in readings."}</p>
        )}
        {manual && enabled && opening && next && !active && (
          <p className="help">Next private day · {next}. {next < opening + DAYS
            ? "Add an event below for that day to include it. Earlier days stay as recorded."
            : "This is beyond the event picker’s 30-day window. You can keep rehearsing or start fresh from the film’s open day."}</p>
        )}
        {enabled && paused && <p className="text-warn">Resume the world simulation to allow daily preparation.</p>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className={failed ? "text-warn" : "text-soft"}>
            {latest ? <>
              {latest.run_date} · Day {latest.day} · {done ? "Prepared today" : active ? "Preparing…" :
                expired ? "Preparation timed out" : latest.status === "failed" ? latest.error || "Preparation failed" : "Prepared"}
            </> : enabled && !warning ? "Waiting for the first run." : "No current run."}
          </p>
          <button type="button" className="link-accent" disabled={pending}
            onClick={() => { setMessage(undefined); start(() => router.refresh()); }}>Refresh status</button>
        </div>
        {routes ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
            <div className="grid max-w-xl gap-1">
              <h3 className="font-medium">Route learning · {version ? `Now ${routes.current ? "on" : "off"} · ` : ""}
                Next fresh rehearsal {routes.next ? "on" : "off"}</h3>
              <p id="route-help" className="help">Characters can use past outcomes with the same partner.
                In new rehearsals they can accept an invitation, revisit a booking and put a completed check aside.
                The current rehearsal keeps its starting setting. Scheduling and spending permissions stay unchanged.</p>
            </div>
            <button className="btn" type="button" disabled={pending} aria-describedby="route-help"
              aria-label={`${routes.next ? "Disable" : "Enable"} route learning for fresh rehearsals`} onClick={() => {
              setConfirmation(undefined);
              setMessage(undefined);
              start(async () => {
                try {
                  setMessage(await saveRouteSetting(project, routes.version, version, !routes.next));
                } catch {
                  setMessage({ error: "Connection lost. Refresh to check route learning." });
                }
              });
            }}>
              {routes.next ? "Disable" : "Enable"} for fresh rehearsals
            </button>
          </div>
        ) : <p className="help">Route learning settings are unavailable.</p>}
        {message && ("error" in message ? <p className="text-danger" role="alert">{message.error}</p>
          : <p className="text-accent" role="status">{message.notice}</p>)}
        {recap && (
          <div className="grid min-w-0 gap-2 border-t border-line pt-2">
            {!recap.summary.morning && <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-medium">Latest completed rehearsal</p>
                <StoryStamp day={recap.day} branch={storyBranch(recap.id)} />
              </div>
              <a href={link(recap.id)} className="link-accent">Watch day {recap.day} →</a>
            </div>}
            <LessonSummary {...recap} />
          </div>
        )}
        {(history.length > 0 || ended) && (
          <div className="grid gap-2 border-t border-line pt-2">
            {history.length > 0 && <details>
              <summary className="cursor-pointer">Recent run history ({history.length})</summary>
              <ul className="mt-2 divide-y divide-line">
                {history.map(run => (
                  <li key={run.id} className="flex min-h-11 flex-wrap items-center justify-between gap-2">
                    <span>{run.run_date} · Day {run.day}{run.generation !== latest?.generation && " · Earlier rehearsal"}</span>
                    {run.status === "complete" ? <a className="link-accent" href={link(run.id)}>Watch saved run →</a>
                      : <span className="text-muted">{run.status === "failed" ? "Failed" : run.id === latest?.id && active ? "Preparing…" : "Incomplete"}</span>}
                  </li>
                ))}
              </ul>
            </details>}
            {((manual && latest) || ended) && (confirmation === version ? (
              <div className="grid gap-2">
                <p>Start again from the film’s open day? The next run will skip all prior rehearsal lessons.
                  You can still watch earlier runs.</p>
                <div className="flex flex-wrap gap-2">
                  <button className="btn" type="button" onClick={() => setConfirmation(undefined)}>Cancel</button>
                  <button className="btn" type="button" onClick={() => send("reset")} disabled={pending}>Confirm fresh start</button>
                </div>
              </div>
            ) : <button type="button" className="link-accent w-fit" disabled={pending} onClick={() => setConfirmation(version)}>
              Start fresh…
            </button>)}
          </div>
        )}
      </section>
    </>
  );
}
