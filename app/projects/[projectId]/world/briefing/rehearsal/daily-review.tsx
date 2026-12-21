"use client";

import { useMemo, useState } from "react";
import { storyChoices } from "@/lib/rehearsal/choices";
import type { DailyResult } from "@/lib/rehearsal/daily";
import { directedPaths } from "@/lib/rehearsal/director-beats";
import type { Path } from "@/lib/rehearsal/writer-packet";
import { LessonSummary } from "./daily-panel";
import { Watch } from "./watch";
import { WriterPacket } from "./writer-packet";

export function DailyReview({ result, beatVersion }: { result: DailyResult; beatVersion: number }) {
  const { seed, run, day, id, runDate, project } = result;
  const groups = useMemo(() => {
    const { shortlist, more } = storyChoices(run, seed.actors);
    // Even a quiet day can be written from one person's point of view.
    // This is a director's prompt, not a simulated choice or encounter.
    const follow = seed.actors.flatMap(({ id, name }): Path[] => {
      const step = run.steps.find(s => s.day === day && s.actor === id);
      return step ? [{
        day, actor: id, question: "Follow " + name + " on Day " + day, followUps: [],
        stakes: step.goal ? [{ name, kind: step.goal.kind, aim: step.goal.aim }] : [],
      }] : [];
    });
    return [
      { label: "Director events · fiction", paths: directedPaths(run, seed) },
      { label: "Story openings", paths: [...shortlist, ...more] },
      { label: "Director’s point of view", paths: follow },
    ].filter(group => group.paths.length);
  }, [run, seed, day]);
  const paths = groups.flatMap(group => group.paths);
  const [choice, setChoice] = useState("");
  const path = choice ? paths[Number(choice)] : undefined;
  return (
    <>
      <div className="grid gap-2 text-sm">
        <p className="text-soft">{runDate} UTC · Saved through private Day {day} · Learning on.
          Later edits to the cast and director events leave this rehearsal unchanged.</p>
        <LessonSummary id={id} day={day} summary={result.summary} />
        <a className="link-accent w-fit" href="#story-choices">Choose a story path ↓</a>
      </div>
      <Watch initialDay={day} seed={seed} path={run} baseline={run} />
      <section id="story-choices" className="panel grid min-w-0 scroll-mt-20 gap-3 p-5 sm:p-7" aria-labelledby="choices-title">
        <h2 className="display text-3xl" id="choices-title">Story choices</h2>
        <label className="grid min-w-0 gap-1 text-sm">
          Director’s choice
          <select className="field min-w-0 max-w-full" value={choice} onChange={event => setChoice(event.target.value)}>
            <option value="">Choose a path from this saved rehearsal</option>
            {groups.map(group => (
              <optgroup key={group.label} label={group.label}>
                {group.paths.map(p => <option key={paths.indexOf(p)} value={paths.indexOf(p)}>Day {p.day} · {p.question}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        {path?.stakes.map((stake, i) => <p key={i} className="text-sm text-soft">{stake.name} · {stake.kind} · {stake.aim}</p>)}
      </section>
      <WriterPacket projectId={project} beatVersion={beatVersion} path={path} saved={{ id, day, runDate }}
        rehearsal={{ seed, run, savedThrough: day, sources: "both", backfill: false, plans: [], learning: true }} />
    </>
  );
}
