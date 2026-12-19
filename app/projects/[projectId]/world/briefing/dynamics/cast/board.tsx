"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { direction } from "@/lib/characters/dynamics";
import { disposition, selectable, MAX_BATCH, type CastRow } from "@/lib/characters/cast-review";
import { ROLE_LABEL } from "@/lib/characters/roles";
import { approveQuiet } from "./actions";

function Score({ label, value, change }: { label: string; value: number; change: number }) {
  return (
    <div className="tabular-nums">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="whitespace-nowrap text-lg">
        {value}
        {change !== 0 && (
          <>
            {" "}
            <span className="text-muted">→</span> <strong>{value + change}</strong>
          </>
        )}
      </dd>
    </div>
  );
}

function status(row: CastRow, day: number) {
  const b = row.preview;
  switch (disposition(row, day)) {
    case "approved":
      return (
        ({ quiet: "Quiet day", contact: "Exchange", trigger: "Reaction" } as const)[row.approved!] +
        " approved"
      );
    case "opening":
      return "Opening scores";
    case "blocked":
      return "Check score history";
    case "steady":
      return b?.rate === 0 ? "Recovery off" : "At rest";
    case "routine":
      return "Recovery";
    case "attention":
      if (b && (row.stress >= row.threshold || row.stress + b.ds >= row.threshold)) return direction(b).label;
      return b && b.ds > 0
        ? b.dh < 0
          ? "Stress rises, happiness falls"
          : "Stress rises"
        : "Happiness falls";
  }
}

export function Board({ project, day, rows }: { project: string; day: number; rows: CastRow[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  // Object identity ties every tick to the preview that was actually displayed.
  // A refreshed roster cannot inherit ticks for different scores.
  const [chosen, setChosen] = useState<CastRow[]>([]);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState("");
  const selected = rows.filter((row) => chosen.includes(row) && selectable(row, day));
  const routine = rows.filter((row) => disposition(row, day) === "routine");
  const ready = rows.filter((row) => selectable(row, day));
  const manual = ready.length - routine.length;
  const base = "/projects/" + project + "/world/briefing/dynamics";
  function choose(next: CastRow[]) {
    if (!next.length || !selected.length) setNote("");
    setChosen(next);
    setReceipt("");
    setError("");
  }
  function approve() {
    if (!selected.length || pending || !note.trim()) return;
    start(async () => {
      const result = await approveQuiet(
        project,
        day,
        selected.map((row) => row.preview!),
        note.trim(),
      ).catch(() => null);
      if (!result || "error" in result) {
        setError(result?.error ?? "Couldn’t confirm the outcome. Reload to check which scores were saved.");
        return;
      }
      setReceipt("Day " + day + " · Approved for " + selected.map((row) => row.name).join(", ") + ".");
      setChosen([]);
      setNote("");
      router.refresh();
    });
  }
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-y border-line py-3">
        <p className="text-sm tabular-nums">
          <strong>{rows.length}</strong> tracked · <strong>{ready.length}</strong> quiet-day changes ·{" "}
          <strong>{rows.filter((r) => r.approved).length}</strong> approved
        </p>
        {ready.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {routine.length > 0 && routine.length <= MAX_BATCH && (
              <button
                className="btn"
                disabled={
                  pending ||
                  !!error ||
                  routine.every((r) => selected.includes(r)) ||
                  selected.filter((r) => !routine.includes(r)).length + routine.length > MAX_BATCH
                }
                onClick={() => choose(Array.from(new Set([...selected, ...routine])))}
              >
                Select routine recoveries ({routine.length})
              </button>
            )}
            <button
              className="btn-quiet"
              disabled={!selected.length || pending || !!error}
              onClick={() => choose([])}
            >
              Clear
            </button>
          </div>
        )}
      </div>
      {day === 1 ? (
        <p className="help">Recovery starts on Day 2. Open a character to direct a reaction today.</p>
      ) : !ready.length ? (
        <p className="help">
          No quiet-day changes to approve. Open a character to see their history or direct another response.
        </p>
      ) : (
        <p className="help">
          Scores show now → proposed. Routine recoveries keep stress below the breaking point without raising
          stress or lowering happiness.{" "}
          {manual > 0 && (
            <strong className="text-ember">
              Choose the other {manual === 1 ? "change" : manual + " changes"} individually.
            </strong>
          )}{" "}
          {ready.length > MAX_BATCH && "Choose up to " + MAX_BATCH + " at once."}
        </p>
      )}
      {receipt && (
        <p className="rounded-md bg-ok-soft p-3 text-ok" role="status">
          {receipt}
        </p>
      )}
      {selected.length > 0 && (
        <div className="sticky top-2 z-10 flex items-center justify-between gap-3 rounded-lg border border-line-strong bg-panel-2 px-4 text-sm shadow-sm">
          <span aria-live="polite">
            {selected.length} of {ready.length} selected
          </span>
          <a className="link-accent" href="#decision">
            Review selection ↓
          </a>
        </div>
      )}
      <ul className="panel divide-y divide-line" aria-label="Cast scores">
        {rows.map((row) => {
          const b = row.preview,
            state = disposition(row, day),
            active = selectable(row, day),
            checked = selected.includes(row);
          return (
            <li
              key={row.character}
              className={
                "grid items-start gap-x-3 gap-y-2 px-4 py-3 md:grid-cols-[minmax(0,1fr)_minmax(11rem,0.9fr)_minmax(8rem,0.8fr)] " +
                (checked ? "bg-accent-soft" : "")
              }
            >
              <div className="flex min-w-0 items-start gap-3">
                {active && (
                  <input
                    aria-label={"Choose " + row.name}
                    type="checkbox"
                    checked={checked}
                    disabled={pending || !!error || (!checked && selected.length >= MAX_BATCH)}
                    className="mt-1 size-5 shrink-0 accent-brand"
                    onChange={(e) =>
                      choose(e.target.checked ? [...selected, row] : selected.filter((x) => x !== row))
                    }
                  />
                )}
                <div>
                  <Link
                    href={base + "?character=" + row.character}
                    prefetch={false}
                    className="text-lg font-semibold hover:underline"
                  >
                    {row.name} ↗
                  </Link>
                  <p className="text-xs text-muted">
                    {ROLE_LABEL[row.role]} · Breaking point {row.threshold}
                  </p>
                </div>
              </div>
              <dl className="grid grid-cols-2 gap-2">
                <Score label="Stress" value={row.stress} change={active ? b!.ds : 0} />
                <Score label="Happiness" value={row.happiness} change={active ? b!.dh : 0} />
              </dl>
              <div className="text-sm">
                <p
                  className={
                    state === "attention"
                      ? "font-semibold text-ember"
                      : state === "approved"
                        ? "text-ok"
                        : "text-soft"
                  }
                >
                  {status(row, day)}
                </p>
                {b && !b.busy && (
                  <details className="mt-1 text-xs text-muted">
                    <summary className="cursor-pointer text-accent">
                      {b.rate}% recovery {b.burden > 0 ? "· Fear +" + b.burden : ""} · Targets
                    </summary>
                    <p className="mt-2">
                      Stress toward {Math.min(100, b.baseStress + b.burden)} · Happiness toward{" "}
                      {b.baseHappiness}
                    </p>
                    {b.fears.map((f) => (
                      <p className="mt-1" key={f.id}>
                        {f.title} · {f.level}/100
                      </p>
                    ))}
                  </details>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {ready.length > 0 && (
        <section id="decision" className="panel grid scroll-mt-20 gap-3 p-5">
          <h2 className="display text-2xl" aria-live="polite">
            {selected.length} selected · Day {day}
          </h2>
          {selected.length > 0 ? (
            <>
              <p>{selected.map((r) => r.name).join(" · ")}</p>
              <label className="grid gap-1 text-sm">
                Why is this a quiet day for them?
                <textarea
                  className="field"
                  maxLength={400}
                  value={note}
                  disabled={pending || !!error}
                  onChange={(e) => setNote(e.target.value)}
                />
              </label>
              <p className="help">
                This private reason goes on each selected beat. If any preview changes, the whole selection
                stops. Each approval can be withdrawn individually until another score is recorded for that
                character or the day closes.
              </p>
              {!error && (
                <button
                  type="button"
                  className="btn-primary justify-self-start"
                  disabled={pending || !note.trim()}
                  onClick={approve}
                >
                  {pending
                    ? "Checking scores…"
                    : "Approve " +
                      selected.length +
                      " quiet-day " +
                      (selected.length === 1 ? "change" : "changes")}
                </button>
              )}
            </>
          ) : (
            <p className="help">
              Choose the changes to approve together. Unchecked characters keep their scores.
            </p>
          )}
          {error && (
            <div role="alert">
              <p className="text-danger">{error}</p>
              <button className="btn mt-2" onClick={() => window.location.reload()}>
                Reload cast
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
