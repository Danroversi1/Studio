"use client";
import { useState, useTransition } from "react";
import { previewReactions } from "@/app/projects/[projectId]/market-actions";
import { reaction } from "@/lib/ticker/appraisal";
import type { Stake } from "@/lib/ticker/market-stakes";

function Impact({ stress, happiness }: { stress: number; happiness: number }) {
  return (
    <strong>
      {stress && happiness
        ? "Mixed feelings · "
        : stress
          ? "Threat · "
          : happiness
            ? "Opportunity · "
            : "Below threshold · "}
      Stress +{stress} · Happiness +{happiness}
    </strong>
  );
}

export function Appraisal({ project, day, stake }: { project: string; day: number; stake?: Stake }) {
  const [shift, setShift] = useState(0);
  const [busy, start] = useTransition();
  const [rows, setRows] = useState<Awaited<ReturnType<typeof previewReactions>>>();
  const [failed, setFailed] = useState(false);
  return (
    <section className="space-y-2 rounded border p-3">
      <h3 className="font-medium">Emotional appraisal · Day {day}</h3>
      <p className="text-muted">
        Director preview only. No mood or history changes. Every 5 percentage points of movement at full stake
        weight suggests one point, rounded to the nearest point and capped at 10 per axis. Review overlapping
        news before adjusting mood.
      </p>
      {stake ? (
        <div className="space-y-1">
          <label className="block">
            What if this future became more or less likely for {stake.name}?{" "}
            <b>
              {shift > 0 ? "+" : ""}
              {shift} percentage points
            </b>
            <input
              className="block w-full"
              type="range"
              min="-100"
              max="100"
              value={shift}
              onChange={(e) => setShift(Number(e.target.value))}
            />
          </label>
          <p>
            Hypothetical · desirability {stake.weight} ·{" "}
            {shift === 0 ? (
              "No change"
            ) : (
              <Impact {...reaction(shift, [{ weight: stake.weight, relation: "yes" }])} />
            )}
          </p>
        </div>
      ) : (
        <p>Choose a stake above to try a hypothetical change.</p>
      )}
      <button
        type="button"
        className="btn"
        disabled={busy}
        onClick={() =>
          start(async () => {
            setFailed(false);
            setRows(undefined);
            try {
              setRows(await previewReactions(project, day));
            } catch {
              setFailed(true);
            }
          })
        }
      >
        {busy ? "Checking daily readings…" : "Preview all linked reactions"}
      </button>
      <div role="status" className="space-y-2">
        {failed && (
          <p>Preview unavailable. Reopen the library and check the film’s timeline and director access.</p>
        )}
        {rows?.length === 0 && (
          <p>No active Yes or No links for tracked characters. Context alone carries no score.</p>
        )}
        {rows?.map(({ market, name, character, through, inputs, move }) => (
          <article className="border-t pt-2 space-y-1" key={market.id + character}>
            <p>
              <b>{name}</b> · through {through} · {market.adapter}
            </p>
            <p>{market.question}</p>
            {inputs.map((i, index) => (
              <p key={index} className="text-muted">
                {i.relation.toUpperCase()} · {i.body} ({i.weight})
              </p>
            ))}
            {!move ? (
              <p>Two consecutive valid daily readings needed.</p>
            ) : (
              <p>
                Yes {move.before}% → {move.after}% ·{" "}
                {move.delta === 0 ? "No change at daily precision" : <Impact {...move} />}
              </p>
            )}
            {inputs.length > 1 && <p>Only the strongest effect on each axis counts for this contract.</p>}
          </article>
        ))}
      </div>
    </section>
  );
}
