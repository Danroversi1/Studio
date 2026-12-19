"use client";

import { useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { storyChoices, type Moment } from "@/lib/rehearsal/choices";
import { realDateOf } from "@/lib/knowledge/timeline";
import { run } from "@/lib/rehearsal/engine";
import { DAYS, type Experiment, type Seed, type Step, type Tactic } from "@/lib/rehearsal/types";
import type { Region, Theme } from "@/lib/society/sources";

const tactics: Record<Tactic, string> = {
  verify: "ask for evidence",
  press: "press for a decision",
  pause: "hold back",
  consult: "ask for help",
};
const themes: Record<Theme, string> = {
  wellbeing: "Well-being",
  jobs: "Jobs",
  prices: "Prices and inflation",
  affordability: "Affordability",
};
const signed = (n: number) => (n > 0 ? "+" + n : String(n));

function Perspective({ step, linked }: { step: Step; linked?: string }) {
  const { goal, cue, recalled } = step;
  return (
    <div className="grid content-start gap-4 text-sm">
      <div>
        <p className="eyebrow">{goal ? goal.kind + " behind the choice" : "Motivation"}</p>
        {goal ? (
          <>
            <h3 className="my-2 text-lg font-semibold">{goal.aim}</h3>
            <p>{goal.why}</p>
            <p className="mt-2 text-soft">What could settle it · {goal.test}</p>
            {goal.stake && <p className="text-soft">At stake · {goal.stake}</p>}
            {goal.commitment && <p className="text-soft">Commitment · {goal.commitment}</p>}
          </>
        ) : (
          <p className="help">No active concern gives this character a clear objective today.</p>
        )}
      </div>
      <div className="border-t border-line pt-3">
        <p className="eyebrow">What changed?</p>
        <p className="my-2">{step.response}</p>
        {cue && (
          <div className="border-l-2 border-brand pl-3">
            <p className="text-xs text-muted">
              {cue.type} · {cue.date} · Assumed exposure{" "}
              {cue.recorded && cue.recorded > cue.date && " · Imported " + cue.recorded}
            </p>
            <p className="font-medium">{cue.title}</p>
            {linked && <p>Relevant concern · {linked}</p>}
            <p className="text-soft">{cue.reason}</p>
          </div>
        )}
      </div>
      {recalled && (
        <div className="bg-accent-soft p-4">
          <p className="eyebrow">Reconsidering Day {recalled.day}</p>
          <p className="my-1 font-medium">{recalled.title}</p>
          <p>First impression · {recalled.first}</p>
          <p>Today’s interpretation · {recalled.now}</p>
        </div>
      )}
    </div>
  );
}

export function Lab({ seed }: { seed: Seed }) {
  const [backfill, setBackfill] = useState(false);
  const [sources, setSources] = useState("both");
  const inputs = useMemo(
    () =>
      sources === "both"
        ? seed
        : {
            ...seed,
            exposures: seed.exposures.map((e) => ({ ...e, cues: e.cues.filter((c) => c.type === sources) })),
          },
    [sources, seed],
  );
  const baseline = useMemo(() => run(inputs, undefined, backfill), [inputs, backfill]);
  const first = baseline.scenes.find((s) => !s.repeat);
  const [day, setDay] = useState(first?.day ?? seed.day);
  const [focus, setFocus] = useState(first?.left ?? seed.actors[0].id);
  const [region, setRegion] = useState<Region>(seed.regions[0] ?? "US");
  const [theme, setTheme] = useState<Theme>("wellbeing");
  const [strength, setStrength] = useState<Experiment["strength"]>(1);
  const [target, setTarget] = useState<string | null>(null);
  const actor = seed.actors.find((a) => a.id === focus) ?? seed.actors[0];
  const name = (id: string) => seed.actors.find((a) => a.id === id)?.name ?? "Unknown character";
  const linkedConcern = (s: Step) =>
    s.cue && s.goal?.concern !== s.cue.concern
      ? seed.actors.find((a) => a.id === s.actor)?.concerns.find((c) => c.id === s.cue?.concern)?.title
      : undefined;
  const active = target !== null && seed.regions.includes(region) && seed.actors.some((a) => a.id === target);
  const result = useMemo(
    () => (active && target ? run(inputs, { actor: target, region, theme, strength }, backfill) : baseline),
    [inputs, baseline, active, target, region, theme, strength, backfill],
  );
  const { steps, scenes } = result;
  const choices = useMemo(() => storyChoices(result, seed.actors), [result, seed.actors]);
  const replay = useRef<HTMLDetailsElement>(null);
  const perspective = useRef<HTMLElement>(null);
  const explore = ({ day, actor, scene }: Moment) => {
    // Mount the right day before moving keyboard focus, even for a second scene on that day.
    flushSync(() => {
      setDay(day);
      setFocus(actor);
    });
    replay.current!.open = true;
    if (scene) {
      const encounter = document.getElementById("encounter-" + scenes.indexOf(scene)) as HTMLDetailsElement;
      encounter.open = true;
      encounter.querySelector("summary")?.focus();
    } else perspective.current?.focus();
  };
  const total = (repeat: boolean) => scenes.filter((s) => s.repeat === repeat).length;
  const crossings = steps.filter((s) => s.crossing);
  const changes = steps.filter((s) => s.changed);
  const todayScenes = scenes.filter((s) => s.day === day);
  const timeline = Array.from({ length: DAYS }, (_, i) => seed.day + i);
  const lastDay = seed.day + DAYS - 1;
  const arc = steps.filter((s) => s.actor === actor.id);
  const moments = arc.filter((s) => s.changed || s.crossing || s.recalled || s.cue);
  const pick = (rows: Step[], d: number, who = actor.id) => rows.find((s) => s.actor === who && s.day === d)!;
  const step = pick(arc, day);
  const base = pick(baseline.steps, day);
  const before = day === seed.day ? actor : pick(arc, day - 1);
  const exposures = seed.exposures.filter((e) => e.actor === actor.id);
  const coverage = exposures.filter((e) => e.coverage).length;
  const trial = active && target ? pick(steps, day, target) : undefined;
  const survey = trial?.survey;
  const daysWithSurvey = steps.filter((s) => s.actor === target && s.survey);
  const trialEnd = active && target ? pick(steps, lastDay, target) : undefined;
  const defaultEnd = active && target ? pick(baseline.steps, lastDay, target) : undefined;
  const counts = [
    [total(false), "New encounters"],
    [total(true), "Repeated encounters"],
    [changes.length, "Changes of plan"],
    [crossings.length, "Breaking point crossings"],
  ] as const;
  const list = (items: typeof choices.shortlist) => (
    <ol className="divide-y divide-line">
      {items.map((choice) => (
        <li
          key={choice.scene ? "scene-" + choice.scene.thread : choice.day + "-" + choice.actor}
          className="grid gap-2 py-5 break-words"
        >
          <p className="eyebrow">
            Day {choice.day} · {choice.stakes.map((s) => s.name).join(" and ")}
          </p>
          <h3 className="text-xl font-semibold">{choice.question}</h3>
          <div className="grid gap-1 text-sm text-soft">
            {choice.stakes.map((m, index) => (
              <p key={index}>
                <span className="font-medium text-ink">
                  {m.name} · {m.kind}
                </span>{" "}
                — {m.aim}
              </p>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button className="btn" onClick={() => explore(choice)}>
              {choice.scene ? "Explore this scene" : "Explore this moment"}
            </button>
            {choice.followUps.length > 0 && (
              <details>
                <summary className="cursor-pointer text-sm">See how it plays out</summary>
                <div className="mt-2 flex flex-wrap gap-2">
                  {choice.followUps.map((m) => (
                    <button key={m.day} className="chip" onClick={() => explore(m)}>
                      Follow-up · Day {m.day}
                    </button>
                  ))}
                </div>
              </details>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
  const settings = (
    <section aria-label="Cast overview" className="grid gap-2">
      <div className="flex flex-wrap justify-between gap-1 text-sm text-muted">
        <p>
          {seed.actors.length} characters · Story days {seed.day}–{lastDay}
        </p>
        <p>
          {seed.anchor
            ? "Knowledge calendar · " +
              realDateOf(seed.day, seed.anchor) +
              " to " +
              realDateOf(lastDay, seed.anchor)
            : "No knowledge calendar · Internal pressures only"}
        </p>
      </div>
      <label className="flex flex-wrap items-center gap-2 text-sm">
        Outside sources
        <select
          className="field w-auto max-w-full"
          value={sources}
          onChange={(e) => setSources(e.target.value)}
        >
          <option value="both">Reports and markets</option>
          <option value="Report">Reports only</option>
          <option value="Market">Markets only</option>
          <option value="none">Neither</option>
        </select>
      </label>
      {(sources === "both" || sources === "Market") && (
        <label className="flex flex-wrap items-center gap-2 text-sm">
          Price history
          <select
            className="field w-auto max-w-full"
            value={backfill ? "retrospective" : "recorded"}
            onChange={(e) => setBackfill(e.target.value === "retrospective")}
          >
            <option value="recorded">Recorded by that day</option>
            <option value="retrospective">Include later imports</option>
          </select>
          {backfill && (
            <span className="text-ember">Retrospective · Later imports are hypothetical evidence only.</span>
          )}
        </label>
      )}
      {trial && (
        <p className="text-sm text-ember">
          Temporary experiment · {name(trial.actor)} · {region} · {themes[theme]} · ±{strength}
        </p>
      )}
    </section>
  );
  const days = (
    <>
      <section className="grid gap-3" aria-label="Story day">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="display text-3xl" aria-live="polite">
            Day {day}
          </h2>
          <div className="flex gap-2">
            <button className="btn" disabled={day === seed.day} onClick={() => setDay(day - 1)}>
              ← Previous
            </button>
            <button className="btn" disabled={day === lastDay} onClick={() => setDay(day + 1)}>
              Next →
            </button>
          </div>
        </div>
        <div className="grid grid-cols-6 gap-1 sm:grid-cols-10 lg:grid-cols-15">
          {timeline.map((d) => {
            const count = scenes.filter((s) => s.day === d).length;
            const risk = crossings.some((s) => s.day === d);
            const source = arc.some((s) => s.day === d && s.cue);
            const label =
              "Day " +
              d +
              " · " +
              count +
              " scene ideas" +
              (risk ? " · Breaking point crossing" : "") +
              (source ? " · Source for " + actor.name : "");
            return (
              <button
                key={d}
                aria-pressed={d === day}
                aria-label={label}
                title={label}
                onClick={() => setDay(d)}
                className="flex min-h-12 flex-col items-center justify-center gap-1 rounded border border-line bg-panel text-sm tabular-nums hover:border-brand aria-pressed:border-brand aria-pressed:bg-brand aria-pressed:text-ink"
              >
                {d}
                <span aria-hidden="true" className="flex h-1.5 gap-1">
                  {count > 0 && <span className="size-1.5 rounded-full bg-current" />}
                  {risk && <span className="size-1.5 rotate-45 bg-ember" />}
                  {source && <span className="size-1.5 border border-current" />}
                </span>
              </button>
            );
          })}
        </div>
        <p className="text-xs text-muted">
          ● Scene idea &nbsp; <span className="text-ember">◆</span> Breaking point crossing &nbsp; □ Source
          for {actor.name} · Outside available dates, only internal pressures continue.
        </p>
      </section>

      <section className="grid gap-3" aria-label="Scene ideas">
        {crossings
          .filter((s) => s.day === day)
          .map((s) => (
            <button key={s.actor} className="btn w-fit text-ember" onClick={() => setFocus(s.actor)}>
              {name(s.actor)} crossed the breaking point · Review
            </button>
          ))}
        {todayScenes.length === 0 && <p className="help">No encounters suggested for Day {day}.</p>}
        {todayScenes.map((scene, i) => (
          <details
            id={"encounter-" + scenes.indexOf(scene)}
            className="panel"
            key={[day, scene.left, scene.right, i].join("-")}
            open={i === 0}
          >
            <summary className="scroll-mt-20 cursor-pointer p-4 sm:p-5">
              <span className="eyebrow">
                {name(scene.left)} and {name(scene.right)} ·{" "}
                {scene.repeat ? "Repeat encounter" : "New scene idea"}
              </span>
              <span className="mt-2 block text-lg font-semibold">{scene.question}</span>
            </summary>
            <div className="grid gap-3 px-4 pb-4 text-sm sm:px-5 sm:pb-5">
              <a className="link-accent w-fit" href="#story-choices">
                Back to story choices ↓
              </a>
              <p>{scene.cause}</p>
              <p className="help">
                Each prediction is a hypothesis. Characters can observe actions in rehearsal. They cannot see
                each other’s private motives.
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                {scene.readings.map((r) => {
                  const point = pick(steps, day, r.observer);
                  const { goal, cue } = point;
                  const linked = linkedConcern(point);
                  const sameSource = cue && cue.id === pick(steps, day, r.target).cue?.id;
                  return (
                    <div key={r.observer} className="grid content-start gap-1 border-t border-line pt-3">
                      <p className="eyebrow">
                        {name(r.observer)} · Private {goal?.kind === "Fear" ? "fear" : "aspiration"}
                      </p>
                      {goal && (
                        <>
                          <p className="font-medium">{goal.aim}</p>
                          <p className="text-soft">Intends to {tactics[goal.tactic]}.</p>
                        </>
                      )}
                      {sameSource && linked && <p>Relevant concern · {linked}</p>}
                      {sameSource && (
                        <p className="text-soft">
                          {cue.effect === "raise"
                            ? "The signal makes the concern more urgent."
                            : cue.effect === "lower"
                              ? "The signal eases the pressure to act."
                              : "The signal needs verification."}
                        </p>
                      )}
                      <p className={"mt-2 " + (r.expected !== r.observed ? "text-ember" : "text-soft")}>
                        {name(r.observer)} expects {name(r.target)} to {tactics[r.expected]}.
                      </p>
                      <p>
                        {name(r.target)}’s choice · {tactics[r.observed]}
                      </p>
                      <p className="mt-1 text-xs text-muted">{r.basis}</p>
                    </div>
                  );
                })}
              </div>
              <div className="flex flex-wrap gap-2">
                {[scene.left, scene.right].map((id) => (
                  <button
                    className="chip"
                    key={id}
                    aria-pressed={actor.id === id}
                    onClick={() => setFocus(id)}
                  >
                    Follow {name(id)}
                  </button>
                ))}
              </div>
            </div>
          </details>
        ))}
      </section>

      <section
        ref={perspective}
        tabIndex={-1}
        className="panel grid scroll-mt-20 gap-5 p-4 sm:p-6"
        aria-label="Character perspective"
      >
        <a className="link-accent w-fit" href="#story-choices">
          Back to story choices ↓
        </a>
        <div className="grid gap-3 sm:grid-cols-2 sm:items-end">
          <label className="grid gap-1 text-sm text-muted">
            Follow a character
            <select className="field" value={actor.id} onChange={(e) => setFocus(e.target.value)}>
              {seed.actors.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
          <div className="text-sm text-muted">
            <p>
              {step.through
                ? "Personal cutoff · " + step.through
                : "No outside evidence available for this day"}
            </p>
            <p>
              {DAYS - coverage} of {DAYS} days without a news snapshot in reach
            </p>
          </div>
        </div>
        {moments.length > 0 && (
          <label className="grid gap-1 text-sm text-muted">
            Jump to a turning point for {actor.name}
            <select
              className="field"
              value={moments.some((m) => m.day === day) ? day : ""}
              onChange={(e) => setDay(Number(e.target.value))}
            >
              <option value="" disabled>
                Choose a day
              </option>
              {moments.map((m) => (
                <option key={m.day} value={m.day}>
                  Day {m.day} ·{" "}
                  {[
                    m.crossing && "Breaking point",
                    m.changed && "Change of plan",
                    m.recalled && "Recalled evidence",
                    m.cue?.type,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="grid gap-5 md:grid-cols-2">
          <div className="grid content-start gap-3 border-t border-line pt-4">
            <p className="eyebrow" aria-live="polite">
              {actor.name} · Day {day}
              {step.changed && " · Change of plan"}
            </p>
            {step.goal && (
              <p className="text-lg font-semibold first-letter:uppercase">
                {tactics[step.goal.tactic]} · Since Day {step.goal.since}
              </p>
            )}
            <dl className="grid grid-cols-2 gap-2">
              {(["stress", "happiness"] as const).map((k) => (
                <div key={k}>
                  <dt className="text-xs capitalize text-muted">{k}</dt>
                  <dd className="display text-3xl">
                    {before[k]} → {step[k]}
                  </dd>
                  {active && <dd className="text-xs text-muted">Without experiment · {base[k]}</dd>}
                </div>
              ))}
            </dl>
            <p className={step.stress >= actor.threshold ? "text-sm text-ember" : "help"}>
              Breaking point {actor.threshold}
              {step.crossing ? " · Crossed today" : ""} · Fear burden +{step.burden}
            </p>
            <p className="help">
              Scores run from −100 to 100. On quiet days, recovery moves toward resting scores. Unresolved
              fears can raise the stress target.
            </p>
          </div>
          <div className="border-t border-line pt-4">
            <Perspective step={step} linked={linkedConcern(step)} />
          </div>
        </div>

        <div className="grid gap-3 border-t border-line pt-4">
          <label className="flex items-center gap-3 font-medium">
            <input
              type="checkbox"
              className="size-5 shrink-0 accent-brand"
              disabled={!seed.regions.length}
              checked={active}
              onChange={(e) => setTarget(e.target.checked ? actor.id : null)}
            />
            Test society’s influence on {trial ? name(trial.actor) : actor.name}
          </label>
          <p className="help">
            {seed.regions.length
              ? "The experiment stays with one person while you follow the cast. Turn it off to restore the original rehearsal."
              : "No regions selected or survey history unavailable. The rest of the rehearsal still works."}
          </p>
          {trial && trialEnd && defaultEnd && (
            <>
              {trial.actor !== actor.id && (
                <button className="btn w-fit" onClick={() => setTarget(actor.id)}>
                  Switch experiment to {actor.name}
                </button>
              )}
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="text-sm text-muted">
                  Region
                  <select
                    className="field"
                    value={region}
                    onChange={(e) => setRegion(e.target.value as Region)}
                  >
                    {seed.regions.map((r) => (
                      <option key={r} value={r}>
                        {r === "EU" ? "EU / euro area" : "United States"}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-sm text-muted">
                  Theme
                  <select className="field" value={theme} onChange={(e) => setTheme(e.target.value as Theme)}>
                    {Object.entries(themes).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-sm text-muted">
                  Sensitivity
                  <select
                    className="field"
                    value={strength}
                    onChange={(e) => setStrength(Number(e.target.value) as Experiment["strength"])}
                  >
                    {[1, 2, 3].map((n) => (
                      <option key={n} value={n}>
                        ±{n} {n === 1 ? "point" : "points"}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div aria-live="polite" className="grid gap-2 bg-accent-soft p-4 text-sm">
                {survey ? (
                  <>
                    <p>
                      {survey.source} · {survey.date} ·{" "}
                      {survey.trend === "better" ? "Improving" : "Worsening"}
                    </p>
                    <p>
                      Day {day} · Stress target {signed(trial.shift)} · Happiness target{" "}
                      {signed(-trial.shift)}
                    </p>
                  </>
                ) : (
                  <p>No survey shift on Day {day}.</p>
                )}
                <p>
                  Days with a reading · {daysWithSurvey.length} of {DAYS}. On Day {lastDay}, compared with the
                  same sources without survey influence, {name(trial.actor)} has a change in stress of{" "}
                  {signed(trialEnd.stress - defaultEnd.stress)} and happiness of{" "}
                  {signed(trialEnd.happiness - defaultEnd.happiness)}.
                </p>
                {!survey && daysWithSurvey[0] && (
                  <button className="btn w-fit" onClick={() => setDay(daysWithSurvey[0].day)}>
                    First reading · Day {daysWithSurvey[0].day}
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </section>
    </>
  );
  return (
    <>
      {settings}
      <details ref={replay}>
        <summary className="cursor-pointer py-2 text-sm font-medium">
          Day by day, sources and survey experiment
        </summary>
        <div className="grid gap-5 pt-2">
          <a className="link-accent w-fit" href="#story-choices">
            Back to story choices ↓
          </a>
          <span className="text-muted" aria-live="polite">
            {new Set(steps.filter((s) => s.cue).map((s) => s.actor)).size} of {seed.actors.length} characters
            have a matching source in this run
          </span>
          <dl className="grid grid-cols-2 gap-3 border-y border-line py-4 sm:grid-cols-4">
            {counts.map(([n, label]) => (
              <div key={label} className="flex flex-col-reverse gap-1">
                <dt className="text-xs text-muted">{label}</dt>
                <dd className="display text-4xl">{n}</dd>
              </div>
            ))}
          </dl>
          {days}
        </div>
      </details>

      <section
        id="story-choices"
        tabIndex={-1}
        aria-labelledby="choices-title"
        className="panel scroll-mt-20 px-5 py-5 sm:px-7"
      >
        <h2 className="display text-3xl" id="choices-title">
          Story choices
        </h2>
        <p className="help mt-2" aria-live="polite">
          {choices.shortlist.length
            ? "Explore a possibility or leave it open. Each person’s reasons are private. Nothing here changes the film."
            : "Nothing calls for a scene this time. You can leave the story as it is."}
        </p>
        {choices.shortlist.length > 0 && list(choices.shortlist)}
        {choices.more.length > 0 && (
          <details className="border-t border-line pt-4">
            <summary className="cursor-pointer">Other possibilities ({choices.more.length})</summary>
            {list(choices.more)}
          </details>
        )}
      </section>
    </>
  );
}
