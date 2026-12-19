"use client";

import { useState } from "react";
import { relatedExperiments, relatedTheme } from "@/lib/rehearsal/society";
import { DAYS, type Experiment, type Run, type Seed } from "@/lib/rehearsal/types";

const themes: Record<Experiment["theme"], string> = {
  wellbeing: "Financial outlook",
  jobs: "Jobs",
  prices: "Prices and inflation",
  affordability: "Affordability",
};
const signed = (n: number) => (n > 0 ? "+" : "") + n;

type Props = {
  seed: Seed;
  plans: Experiment[];
  onChange: (next: Experiment[]) => void;
  result: Run;
  baseline: Run;
  day: number;
  follow: (id: string, day: number) => void;
};

export function SocietyControls({ seed, plans, onChange, result, baseline, day, follow }: Props) {
  const [selected, setSelected] = useState("");
  const [draft, setDraft] = useState<Experiment>();
  const person = seed.actors.find((a) => a.id === selected) ?? seed.actors[0];
  if (!person || !seed.regions.length)
    return <p className="help">Societal influence is off. No survey region or history is available.</p>;

  const id = person.id;
  const assignment = plans.find((p) => p.actor === id);
  const match = relatedTheme(person);
  const plan: Experiment =
    assignment ??
    (draft?.actor === id
      ? draft
      : {
          actor: id,
          region: seed.regions[0],
          theme: match?.theme ?? "wellbeing",
          strength: 1,
        });
  const edit = (change: Partial<Omit<Experiment, "actor">>) => {
    const next = { ...plan, ...change };
    setDraft(next);
    if (assignment) onChange(plans.map((p) => (p.actor === id ? next : p)));
  };
  const suggested = relatedExperiments(seed, plan.region, plan.strength, plans);
  const unassigned = seed.actors.filter((a) => !plans.some((current) => current.actor === a.id));
  const additions = suggested.filter((p) => !plans.some((current) => current.actor === p.actor));
  const arc = result.steps.filter((s) => s.actor === id);
  const first = arc.find((s) => s.survey);
  const step = arc.find((s) => s.day === day);
  const last = seed.day + DAYS - 1;

  return (
    <details className="text-sm">
      <summary className="cursor-pointer py-2 font-medium">
        Societal influence · {plans.length ? plans.length + " selected" : "Off"}
      </summary>
      <div className="grid gap-3 border-t border-line py-4">
        <p className="help">
          Private rehearsal only. On quiet days a worsening outlook raises the resting stress target and
          lowers the happiness target. An improving outlook does the reverse. The target shifts by at most
          three points. These choices disappear on reload.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex min-w-0 flex-wrap items-center gap-2">
            Character to test
            <select
              className="field w-auto max-w-full"
              value={id}
              onChange={(e) => {
                setSelected(e.target.value);
                setDraft(undefined);
              }}
            >
              {seed.actors.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                  {plans.some((p) => p.actor === a.id) ? " · included" : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 font-medium">
            <input
              type="checkbox"
              className="size-5 shrink-0 accent-brand"
              checked={!!assignment}
              onChange={(e) => {
                setDraft(plan);
                onChange(e.target.checked ? [...plans, plan] : plans.filter((p) => p.actor !== id));
              }}
            />
            Include {person.name}
          </label>
          {!!plans.length && (
            <button
              type="button"
              className="btn sm:ml-auto"
              onClick={() => {
                setDraft(undefined);
                onChange([]);
              }}
            >
              Reset influence
            </button>
          )}
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="grid gap-1 text-muted">
            Region
            <select
              className="field"
              value={plan.region}
              onChange={(e) => edit({ region: e.target.value as Experiment["region"] })}
            >
              {seed.regions.map((r) => (
                <option key={r} value={r}>
                  {r === "US" ? "United States" : "EU / euro area"}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-muted">
            Theme
            <select
              className="field"
              value={plan.theme}
              onChange={(e) => edit({ theme: e.target.value as Experiment["theme"] })}
            >
              {Object.entries(themes).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-muted">
            Sensitivity
            <select
              className="field"
              value={plan.strength}
              onChange={(e) => edit({ strength: Number(e.target.value) as Experiment["strength"] })}
            >
              {[1, 2, 3].map((n) => (
                <option key={n} value={n}>
                  ±{n} {n === 1 ? "point" : "points"}
                </option>
              ))}
            </select>
          </label>
        </div>
        {!!unassigned.length && (
          <button
            className="btn w-fit text-left"
            type="button"
            onClick={() => onChange([...plans, ...unassigned.map((a) => ({ ...plan, actor: a.id }))])}
          >
            Try {plan.region} · {themes[plan.theme]} · ±{plan.strength} on{" "}
            {plans.length ? "remaining" : "all"} cast ({unassigned.length})
          </button>
        )}
        {match?.theme === plan.theme && <p className="help">Possible link · {match.title}</p>}
        {additions.length > 0 && (
          <details>
            <summary className="cursor-pointer">Suggest survey themes from open concerns</summary>
            <p className="my-2 text-soft">
              {additions
                .map((p) => seed.actors.find((a) => a.id === p.actor)?.name + " · " + themes[p.theme])
                .join(" / ")}
            </p>
            <button type="button" className="btn" onClick={() => onChange(suggested)}>
              Include suggested cast · {plan.region} · ±{plan.strength}
            </button>
          </details>
        )}
        {assignment && (
          <div className="grid gap-2 bg-accent-soft p-4" aria-live="polite">
            <p className="font-medium">
              {person.name} · {plan.region} · {themes[plan.theme]} · ±{plan.strength}
            </p>
            {step?.survey ? (
              <p>
                {step.survey.source} · {step.survey.date} ·{" "}
                {step.survey.trend === "better" ? "Improving" : "Worsening"}
                <br />
                Day {day} targets · stress {signed(step.shift)} · happiness {signed(-step.shift)}
              </p>
            ) : (
              <p>
                {first
                  ? "No survey shift on Day " + day + "."
                  : "No eligible quiet day with a directional reading for this combination."}
              </p>
            )}
            <p className="text-soft">Difference from the same run without societal influence</p>
            {[...new Set([day, last])].map((d) => {
              const test = arc.find((s) => s.day === d);
              const base = baseline.steps.find((s) => s.actor === id && s.day === d);
              if (!test || !base) return null;
              return (
                <p key={d} className="tabular-nums">
                  Day {d} · stress {signed(test.stress - base.stress)} · happiness{" "}
                  {signed(test.happiness - base.happiness)}
                </p>
              );
            })}
            {first && (
              <div className="flex flex-wrap items-center gap-2">
                <button className="btn w-fit" type="button" onClick={() => follow(id, first.day)}>
                  First reading · Day {first.day}
                </button>
                {first.day !== day && first.survey && (
                  <span className="text-xs text-muted">
                    {first.survey.source} · {first.survey.date}
                  </span>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </details>
  );
}
