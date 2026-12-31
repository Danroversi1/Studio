"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { DirectorEvents } from "./director-events";
import { Watch, type OpeningNote } from "./watch";
import { directedPaths, playableBeats, privateReading, type BeatChange, type SavedBeats } from "@/lib/rehearsal/director-beats";
import { changeBeat } from "./beat-actions";
import { WriterPacket } from "./writer-packet";
import { storyChoices, type Moment } from "@/lib/rehearsal/choices";
import { realDateOf } from "@/lib/knowledge/timeline";
import { enact } from "@/lib/rehearsal/aftermath";
import type { ConsequencePage } from "@/lib/rehearsal/consequence-page";
import { ConsequencePreview } from "./consequence-preview";
import type { Sharing } from "@/lib/rehearsal/sharing";
import { DAYS, type Experiment, type Seed, type Step } from "@/lib/rehearsal/types";
import type { ReviewPage } from "@/lib/rehearsal/judge-batches";
import { JudgeControls } from "./judge-controls";
import { RetestDay, RetestPreview, sharingKey } from "./retest-preview";
import { CastTransfer } from "./cast-transfer";
import { TrialPlayer } from "./trial-player";
import { SocietyControls } from "./society-controls";
import { actions as tactics } from "@/lib/rehearsal/drama";

function Perspective({ step, linked, name }: { step: Step; linked?: string; name: (id: string) => string }) {
  const { goal, cue, recalled } = step;
  const [interpretation] = privateReading(step);
  return (
    <div className="grid content-start gap-4 text-sm">
      <RetestDay step={step} name={name} />
      <div>
        <p className="eyebrow">{goal ? goal.kind + " behind the choice" : "Motivation"}</p>
        {goal ? (
          <>
            <h3 className="my-2 text-lg font-semibold">{goal.aim}</h3>
            <p className="font-medium">
              {step.dispatch || step.answer ? "Ongoing task" : "Next move"} · {goal.task}
            </p>
            <p className="mt-1">{goal.why}</p>
            {goal.responseTo && (
              <p className="mt-2 text-soft">
                On Day {goal.responseTo.day}, {name(step.actor)} expected {name(goal.responseTo.target)} to{" "}
                {tactics[goal.responseTo.expected]}. Instead, {name(goal.responseTo.target)} chose to{" "}
                {tactics[goal.responseTo.actual]}.
              </p>
            )}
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
        {step.turn && ["redirect", "replace", "release"].includes(step.turn.kind) && (
          <p className="mt-2">
            Previous aim · {step.turn.before}
            <br />
            {step.turn.why}
          </p>
        )}
        <p className="my-2">{step.response}</p>
        {interpretation && <p className="mb-2 break-words">{interpretation}</p>}
        {step.survey && (
          <p className="mb-2 text-soft">
            Survey · {step.survey.source} · {step.survey.date} ·{" "}
            {step.survey.trend === "better" ? "Improving" : "Worsening"} {step.survey.theme}. Resting stress
            shifts by {step.shift} and happiness by {-step.shift} for this rehearsal.
          </p>
        )}
        {cue && (
          <div className="border-l-2 border-brand pl-3">
            <p className="text-xs text-muted">
              {cue.type} · {cue.date} · Assumed exposure{" "}
              {cue.recorded && cue.recorded > cue.date && " · Imported " + cue.recorded}
            </p>
            <p className="font-medium">{cue.title}</p>
            {linked && <p>Relevant concern · {linked}</p>}
            {cue.question && cue.question !== goal?.task && <p>{cue.question}</p>}
            <details>
              <summary className="cursor-pointer text-soft">Why this source?</summary>
              <p>{cue.reason}</p>
              {cue.earlier && (
                <p>
                  Also seen on Day {cue.earlier.reached} · published {cue.earlier.date} · {cue.earlier.title}
                </p>
              )}
            </details>
            {step.impression && !recalled && <p className="mt-2">Interpretation · {step.impression}</p>}
          </div>
        )}
        {step.investigations?.map((i) => (
          <details key={i.id + i.concern} className="mt-3">
            <summary className="cursor-pointer">Worth investigating · {i.question}</summary>
            <p>
              {i.date} · {i.title}
            </p>
            <p className="text-soft">{i.reason}. This question has no effect on the rehearsal.</p>
          </details>
        ))}
      </div>
      {recalled && (
        <div className="bg-accent-soft p-4">
          <p className="eyebrow">Reconsidering Day {recalled.day}</p>
          <p className="my-1 font-medium">{recalled.aim}</p>
          <p>
            {recalled.title}
            {recalled.original.date && " · " + recalled.original.date}
          </p>
          <p>First impression · {recalled.first}</p>
          {(recalled.previous.day !== recalled.original.day ||
            recalled.previous.reading !== recalled.original.reading) && (
            <p>
              Day {recalled.previous.day} · {recalled.previous.title} · {recalled.previous.reading}
            </p>
          )}
          <p className="mt-2">Today’s interpretation · {recalled.now}</p>
          <p>{recalled.reason}</p>
          {goal?.concern !== recalled.concern ? (
            <p className="mt-1">
              This changes the reading of a different concern. The current aim still comes first.
            </p>
          ) : (
            goal?.tactic !== recalled.action && <p className="mt-1">Pressure puts this on hold.</p>
          )}
        </div>
      )}
    </div>
  );
}

export function Lab({
  seed,
  notes,
  project,
  saved,
  pages,
  readings,
}: {
  seed: Seed;
  notes?: OpeningNote[];
  project?: string;
  saved?: SavedBeats | null;
  pages?: ReviewPage[];
  readings?: ConsequencePage[];
}) {
  const [relationshipMode, setRelationshipMode] = useState("full");
  const [backfill, setBackfill] = useState(false);
  const [sources, setSources] = useState("both");
  const [learning, setLearning] = useState(true);
  const [remember, setRemember] = useState(seed.relationshipLearning === true);
  // Match only this actor, day and wording. No preference is saved to the film.
  const [sharing, setSharing] = useState(new Map<string, Sharing>());
  const changeSharing = (key: string, value?: Sharing) => {
    setSharing((current) => {
      const next = new Map(current);
      if (value) next.set(key, value);
      else next.delete(key);
      return next;
    });
  };
  const filtered = useMemo(
    () =>
      sources === "both"
        ? seed
        : {
            ...seed,
            exposures: seed.exposures.map((e) => ({
              ...e,
              investigations: sources === "Report" ? e.investigations : undefined,
              cues: e.cues.filter((c) => c.type === sources),
            })),
          },
    [sources, seed],
  );
  const setup = useMemo(() => {
    const selected = !filtered.relationships || relationshipMode === "full" ? filtered
      : relationshipMode === "isolated" ? { ...filtered, withoutCarry: true }
      : { ...filtered, relationships: undefined };
    const local =
      remember === selected.relationshipLearning ? selected : { ...selected, relationshipLearning: remember };
    if (!sharing.size) return local;
    return {
      ...local,
      actors: filtered.actors.map((a) => ({
        ...a,
        concerns: a.concerns.map((c) => {
          const value = sharing.get(sharingKey(filtered, a.id, c));
          return value ? { ...c, sharing: value } : c;
        }),
      })),
    };
  }, [filtered, sharing, remember, relationshipMode]);
  const [confirmed, setConfirmed] = useState<SavedBeats>();
  // A refresh can arrive before or after the save response. Never replay an
  // older set over a newer one or treat an unavailable read as an empty list.
  const current = saved && confirmed && confirmed.version > saved.version ? confirmed : saved;
  const events = useMemo(() => playableBeats(seed, current?.beats ?? []), [seed, current]);
  const [eventDay, setEventDay] = useState<number>();
  const [saving, setSaving] = useState(false);
  async function changeEvents(change: BeatChange) {
    if (!project || !current || saving) return "Reload to check the saved events.";
    setEventDay("add" in change ? change.add.day : undefined);
    setSaving(true);
    try {
      const result = await changeBeat(project, seed.day, current.version, change);
      if ("error" in result) return result.error;
      const beats = "add" in change
        ? [...current.beats, change.add].sort((a, b) => a.day - b.day)
        : current.beats.filter(b => b.id !== change.remove);
      setConfirmed({ beats, version: result.version });
      return "";
    } finally {
      setSaving(false);
    }
  }
  const inputs = useMemo(() => events.length ? { ...setup, directorBeats: events } : setup, [setup, events]);
  // Society's existing comparison keeps the director beats fixed.
  const baseline = useMemo(
    () => enact(inputs, { includeBackfill: backfill, learning }).path,
    [inputs, backfill, learning],
  );
  const first = baseline.scenes.find((s) => !s.repeat);
  const [day, setDay] = useState(first?.day ?? seed.day);
  const [focus, setFocus] = useState(first?.left ?? seed.actors[0].id);
  const [plans, setPlans] = useState<Experiment[]>([]);
  const actor = seed.actors.find((a) => a.id === focus) ?? seed.actors[0];
  const name = (id: string) => seed.actors.find((a) => a.id === id)?.name ?? "Unknown character";
  const linkedConcern = (s: Step) =>
    s.cue && s.goal?.concern !== s.cue.concern
      ? seed.actors.find((a) => a.id === s.actor)?.concerns.find((c) => c.id === s.cue?.concern)?.title
      : undefined;
  const active = plans.length > 0;
  const original = relationshipMode === "full" && !events.length && !active && !backfill && learning && remember && !sharing.size && sources === "both";
  const result = useMemo(
    () =>
      plans.length
        ? enact(inputs, { experiment: plans, includeBackfill: backfill, learning }).path
        : baseline,
    [inputs, baseline, plans, backfill, learning],
  );
  // Watch compares the exact same settings with only the director beats removed.
  const withoutEvents = useMemo(() => events.length
    ? enact(setup, { experiment: plans.length ? plans : undefined, includeBackfill: backfill, learning }).path
    : result, [setup, result, events, plans, backfill, learning]);
  const { steps, scenes } = result;
  const directed = useMemo(() => directedPaths(result, inputs), [result, inputs]);
  const choices = useMemo(() => storyChoices(result, seed.actors), [result, seed.actors]);
  const [selected, setSelected] = useState<(typeof choices.shortlist)[number]>();
  // Choice objects belong to one exact rehearsal. Changing its inputs clears the path.
  const path = selected && (choices.shortlist.includes(selected) || choices.more.includes(selected) || directed.includes(selected)) ? selected : undefined;
  const comparison = useMemo(() => {
    if (!active) return;
    const original = storyChoices(baseline, seed.actors);
    const openings = (set: typeof choices) =>
      [...set.shortlist, ...set.more].map((c) => JSON.stringify([c.day, c.question, c.stakes]));
    const before = new Set(openings(original)),
      after = new Set(openings(choices));
    return {
      added: [...after].filter((k) => !before.has(k)).length,
      removed: [...before].filter((k) => !after.has(k)).length,
    };
  }, [active, baseline, seed.actors, choices]);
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
  const moments = arc.filter(
    (s) =>
      s.directorBeats?.length ||
      s.changed ||
      s.crossing ||
      s.recalled ||
      s.cue ||
      s.investigations?.length ||
      s.labReplies?.length ||
      s.inbox?.length ||
      s.dispatch ||
      s.answer ||
      s.feedback?.length ||
      s.viewChanges?.length,
  );
  const pick = (rows: Step[], d: number, who = actor.id) => rows.find((s) => s.actor === who && s.day === d)!;
  const step = pick(arc, day);
  const base = pick(baseline.steps, day);
  const before = day === seed.day ? actor : pick(arc, day - 1);
  const exposures = seed.exposures.filter((e) => e.actor === actor.id);
  const coverage = exposures.filter((e) => e.coverage).length;
  const counts = [
    [total(false), "New encounters"],
    [total(true), "Repeated encounters"],
    [changes.length, "Changes of plan"],
    [crossings.length, "Breaking point crossings"],
  ] as const;
  const list = (items: typeof choices.shortlist) => (
    <ol className="divide-y divide-line">
      {items.map((choice, i) => (
        <li
          key={choice.scene ? "scene-" + choice.scene.thread : choice.day + "-" + choice.actor + "-" + i}
          className="grid gap-2 py-5 break-words"
        >
          <p className="eyebrow">
            Day {choice.day} · {directed.includes(choice)
              ? [choice, ...choice.followUps].map(m => name(m.actor)).join(" and ")
              : [...new Set(choice.stakes.map((s) => s.name))].join(" and ")}
          </p>
          <h3 className="text-xl font-semibold">{choice.question}</h3>
          {choice.stakes.length > 0 && <details className="text-sm text-soft">
            <summary className="cursor-pointer">Why this choice?</summary>
            {choice.stakes.map((m, index) => (
              <p key={index}>
                <span className="font-medium text-ink">
                  {!choice.scene && !directed.includes(choice) && choice.stakes.length === 2
                    ? index === 0
                      ? "Original aim"
                      : "Competing aim"
                    : m.name + " · " + m.kind}
                </span>{" "}
                — {m.aim}
              </p>
            ))}
          </details>}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button className="btn" onClick={() => explore(choice)}>
              {choice.scene ? "Explore this scene" : "Explore this moment"}
            </button>
            {project && (
              <button
                type="button"
                className="btn"
                disabled={!current || saving}
                aria-pressed={path === choice}
                onClick={() => {
                  setSelected(choice);
                  document.getElementById("writer-packet")?.focus();
                }}
              >
                {path === choice ? "Selected for writing" : "Choose this path"}
              </button>
            )}
            {!directed.includes(choice) && choice.followUps.length > 0 && (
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
      {seed.perspectivesUnavailable && (
        <p className="help">
          Saved interpretations are unavailable. This run uses the concern history and observed actions.
        </p>
      )}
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
      <SocietyControls
        seed={seed}
        plans={plans}
        onChange={setPlans}
        result={result}
        baseline={baseline}
        day={day}
        follow={(actor, day) => explore({ actor, day })}
      />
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
            const entry = pick(arc, d);
            const source =
              entry.cue || entry.labReplies?.length || entry.inbox?.length || entry.feedback?.length;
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
          ● Scene idea &nbsp; <span className="text-ember">◆</span> Breaking point crossing &nbsp; □ Source or
          reply for {actor.name} · Outside available dates, the rehearsal can still follow earlier events.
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
              {scene.perspective?.sides.map(side => <p key={side.actor}>{side.action}</p>)}
              <p className="help">
                Each prediction is a hypothesis. Characters can observe actions in rehearsal. They cannot see
                each other’s private motives.
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                {scene.readings.map((r) => {
                  const point = pick(steps, day, r.observer);
                  const { goal } = point;
                  const source = r.sourceDay != null ? pick(steps, r.sourceDay, r.observer) : undefined;
                  const cue = source?.cue;
                  const linked =
                    source &&
                    cue?.concern !== goal?.concern &&
                    seed.actors.find((a) => a.id === r.observer)?.concerns.find((c) => c.id === cue?.concern)
                      ?.title;
                  return (
                    <div key={r.observer} className="grid content-start gap-1 border-t border-line pt-3">
                      <p className="eyebrow">
                        {name(r.observer)} · Private {goal?.kind === "Fear" ? "fear" : "aspiration"}
                      </p>
                      {goal && (
                        <>
                          <p className="font-medium">{goal.aim}</p>
                          <p className="text-soft">{goal.task}</p>
                        </>
                      )}
                      {linked && <p>Relevant concern · {linked}</p>}
                      {cue && (
                        <p className="text-soft">
                          Day {r.sourceDay} ·{" "}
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
                      <p className="text-soft">{r.update}</p>
                      {point.recalled && (
                        <p className="mt-1 text-soft">
                          Reconsiders Day {point.recalled.day} · {point.recalled.reason}
                        </p>
                      )}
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
        {project && pages && !events.length && (
          <JudgeControls
            project={project}
            pages={sources === "both" || sources === "Report" ? pages : []}
            actor={actor.id}
            name={actor.name}
            day={day}
            follow={setDay}
          />
        )}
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
                    !!m.investigations?.length && "Worth investigating",
                    !!m.labReplies?.length && "Lab reply",
                    !!m.inbox?.length && "Message received",
                    m.dispatch && "Follow-up action",
                    m.answer && "Response chosen",
                    !!m.feedback?.length && "Reply received",
                    !!m.viewChanges?.length && "Relationship memory",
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
                <span className="block text-sm font-normal text-soft">
                  Pursuing this aim since Day {step.goal.started}
                </span>
              </p>
            )}
            <dl className="grid grid-cols-2 gap-2">
              {(["stress", "happiness"] as const).map((k) => (
                <div key={k}>
                  <dt className="text-xs capitalize text-muted">{k}</dt>
                  <dd className="display text-3xl">
                    {before[k]} → {step[k]}
                  </dd>
                  {active && <dd className="text-xs text-muted">Without societal influence · {base[k]}</dd>}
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
            <Perspective step={step} linked={linkedConcern(step)} name={name} />
            {step.recalled && step.recalled.original.type !== "Concern" && (
              <button
                className="btn mt-3"
                onClick={() => explore({ day: step.recalled!.day, actor: step.actor })}
              >
                See the first impression · Day {step.recalled.day}
              </button>
            )}
          </div>
        </div>
      </section>
    </>
  );
  return (
    <>
      <DirectorEvents seed={seed} events={current?.beats ?? []} onChange={changeEvents}
        pending={saving} unavailable={!project || !current} />
      {(project || seed.relationships) && (
        <section className="grid gap-2 border-y border-line py-4 text-sm" aria-label="Relationship perspectives">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-medium">Relationship perspectives</h2>
            {project && <Link className="link-accent" prefetch={false}
              href={"/projects/" + project + "/world/briefing/relationship-frames"}>Review the pairs →</Link>}
          </div>
          {seed.relationships ? <>
            <p>{seed.relationships.frames.map(f => (f.kind === "research" ? "Morning" : "Evening")
              + " · " + name(f.other) + " and " + name(f.hub)).join(" / ")}</p>
            <label className="flex flex-wrap items-center gap-3">
              Compare in Watch
              <select className="field w-auto max-w-full" value={relationshipMode}
                onChange={e => setRelationshipMode(e.target.value)}>
                <option value="full">Approved relationships</option>
                {seed.relationships.frames.length === 2 && <option value="isolated">Keep the meetings separate</option>}
                <option value="off">Relationships off</option>
              </select>
            </label>
            <p className="help" aria-live="polite">
              {relationshipMode === "off" ? "Using the earlier opening moves without pair readings."
                : relationshipMode === "isolated" ? "The evening starts without the morning’s effect on attention."
                : "Follow what each person noticed and how their interpretation changed."}
              {" "}This comparison stays on this page. Saved runs and the schedule stay unchanged.
            </p>
          </> : <p className="help">Approve a pair with an active concern to follow both sides of a conversation.</p>}
        </section>
      )}
      <Watch notes={notes} hindsight={backfill && (sources === "both" || sources === "Market")} key={events.map(b => b.id).join("/")} initialDay={eventDay} seed={inputs} path={result} baseline={withoutEvents}
        onExplore={(day, actor) => explore({ day, actor })} />
      <nav aria-label="Rehearsal tools" className="flex flex-wrap gap-4 text-sm">
        <a href="#story-choices" className="link-accent">Choose a story path ↓</a>
        {project && <a href="#writer-packet" className="link-accent">Writer’s packet ↓</a>}
      </nav>
      {settings}
      <details ref={replay}>
        <summary className="cursor-pointer py-2 text-sm font-medium">
          Day by day, intentions and evidence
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
      <RetestPreview
        seed={inputs}
        result={result}
        follow={(actor, day) => explore({ actor, day })}
        learning={learning}
        onLearning={setLearning}
        onRemember={setRemember}
        sharing={sharing}
        onSharing={changeSharing}
      />
      <CastTransfer seed={inputs} path={result} day={day} />
      {project && (
        <TrialPlayer
          key={JSON.stringify([project, seed.actors.map(a => a.id)])}
          project={project}
          actors={seed.actors}
        />
      )}
      {project && readings && readings.length > 0 && (
        <>
          {/* Keep a paid result and any pending call through settings changes. */}
          <div hidden={!original}>
            <ConsequencePreview project={project} pages={readings} />
          </div>
          {!original && (
            <p className="help">
              For personal AI readings, use both sources and recorded prices. Turn on lab learning and
              Remember past exchanges, use the default relationship setting and a rehearsal without director events or changes to sharing or society.
            </p>
          )}
        </>
      )}

      <section
        id="story-choices"
        tabIndex={-1}
        aria-labelledby="choices-title"
        className="panel scroll-mt-20 px-5 py-5 sm:px-7"
      >
        <h2 className="display text-3xl" id="choices-title">
          Story choices
        </h2>
        {(active || (backfill && (sources === "both" || sources === "Market"))) && (
          <p className="mt-2 text-sm text-ember">
            {active && "Societal influence is on for this rehearsal. "}
            {backfill &&
              (sources === "both" || sources === "Market") &&
              "Hindsight · later market imports included."}
          </p>
        )}
        {comparison && (
          <p className="text-sm mt-1" aria-live="polite">
            {comparison.added || comparison.removed
              ? "Compared with influence off · " +
                comparison.added +
                " openings added, " +
                comparison.removed +
                " removed. A different day counts as a different opening."
              : "The same choices open on the same days with influence off."}
          </p>
        )}
        <p className="help mt-2" aria-live="polite">
          {choices.shortlist.length || directed.length
            ? "Let it develop by default. Explore any scene that interests you. Nothing here changes the film."
            : "Nothing calls for a scene this time. You can leave the story as it is."}
        </p>
        {directed.length > 0 && list(directed)}
        {choices.shortlist.length > 0 && list(choices.shortlist)}
        {choices.more.length > 0 && (
          <details className="border-t border-line pt-4">
            <summary className="cursor-pointer">Other possibilities ({choices.more.length})</summary>
            <p className="help mt-2">
              The five above give priority to breaking points, then stronger concerns, then unexpected
              responses. Both lists follow story order.
            </p>
            {list(choices.more)}
          </details>
        )}
      </section>
      {project && (
        <WriterPacket projectId={project} path={saving || !current ? undefined : path} beatVersion={current?.version ?? 0}
          rehearsal={{ seed: inputs, run: result, sources, backfill, plans, learning, withoutEvents }} />
      )}
    </>
  );
}
