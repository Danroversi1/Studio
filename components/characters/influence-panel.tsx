"use client";
import { useState, useTransition } from "react";
import {
  suggestEvidence,
  setInfluence,
  fillInfluenceHistory,
} from "@/app/projects/[projectId]/evidence-actions";
import { validInfluence, type Scope } from "@/lib/characters/influences";

type Result = Awaited<ReturnType<typeof suggestEvidence>>;
export function InfluencePanel({
  scope,
  result,
  refresh,
}: {
  scope: Scope;
  result: Result;
  refresh: (message: string) => void;
}) {
  const { markets, links, ready } = result.settings;
  const [series, select] = useState("");
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  const available = markets.filter((m) => m.local && !m.paused);
  const market = available.find((m) => m.id === series);
  const current = links.find((l) => l.series_id === series);
  function run(fn: () => Promise<string>) {
    start(async () => {
      setError("");
      try {
        refresh(await fn());
      } catch {
        setError("Unable to complete the request. Check the source and reload the concern.");
      }
    });
  }
  if (!ready) return <p>Market influence requires the database update.</p>;
  return (
    <details className="min-w-0">
      <summary className="cursor-pointer text-accent">Market influence ({links.length})</summary>
      <fieldset disabled={busy} className="grid gap-3 min-w-0 py-2">
        <p className="text-xs text-muted">
          Decide how a change in expectations might affect this concern. Each change needs separate approval.
          Direct stake evidence takes priority for the same market.
        </p>
        {links.map((l) => {
          const m = available.find((m) => m.id === l.series_id);
          const active = m && result.through && validInfluence(l, m, result.through, scope.day);
          return (
            <div key={l.id} className="grid gap-2 border-t pt-2">
              <strong>{l.question}</strong>
              <p>
                Day {l.day} · A rising Yes price would {l.direction} intensity. {l.reason}
              </p>
              {!active ? (
                <p>Inactive. Check the timeline, market and deadline or replace the link.</p>
              ) : (
                result.missing.includes(l.series_id) && (
                  <div>
                    <p>
                      Missing daily readings through {result.through}. Fill gaps in this film’s Ticker for up
                      to seven completed days. Existing readings stay in place.
                    </p>
                    <button
                      className="btn"
                      type="button"
                      onClick={() => run(() => fillInfluenceHistory(scope, l.id, result.through!))}
                    >
                      Fill missing prices
                    </button>
                  </div>
                )
              )}
              <button
                className="btn justify-self-start"
                type="button"
                onClick={() =>
                  run(
                    async () =>
                      (await setInfluence(scope, l.series_id, l.id, "remove", "", l.question, l.deadline)) ??
                      "Influence removed.",
                  )
                }
              >
                Remove influence
              </button>
            </div>
          );
        })}
        {available.length ? (
          <form
            className="grid min-w-0 gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!market) return;
              const fields = new FormData(e.currentTarget);
              const direction = fields.get("direction");
              if (direction !== "raise" && direction !== "lower") return;
              run(
                async () =>
                  (await setInfluence(
                    scope,
                    series,
                    current?.id ?? null,
                    direction,
                    String(fields.get("reason")),
                    market.question,
                    market.deadline,
                  )) ?? "Influence saved. No intensity change.",
              );
            }}
          >
            <label>
              Film market
              <select className="field" value={series} required onChange={(e) => select(e.target.value)}>
                <option value="">Choose a market</option>
                {available.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.adapter} · {m.question}
                  </option>
                ))}
              </select>
            </label>
            {market && (
              <div className="grid gap-2 min-w-0" key={series}>
                <a className="underline" href={market.url} target="_blank" rel="noopener noreferrer">
                  {market.question} · {market.deadline || "No stated deadline"}
                </a>
                <label>
                  When Yes rises
                  <select name="direction" required defaultValue="" className="field">
                    <option value="">Choose the effect</option>
                    <option value="raise">Raise intensity</option>
                    <option value="lower">Lower intensity</option>
                  </select>
                </label>
                <p className="text-xs">A falling price suggests the opposite effect.</p>
                <label>
                  Why does this matter to them?
                  <textarea name="reason" required maxLength={240} className="field" />
                </label>
                <button className="btn-primary">
                  {current ? "Approve replacement" : "Approve influence"} · Day {scope.day}
                </button>
              </div>
            )}
          </form>
        ) : (
          <p>Follow a market in this film’s Ticker to add an influence.</p>
        )}
        {busy && <p role="status">Working…</p>}
        {error && <p role="alert">{error}</p>}
      </fieldset>
    </details>
  );
}
