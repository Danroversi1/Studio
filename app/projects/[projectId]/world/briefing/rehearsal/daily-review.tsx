"use client";

import { useMemo, useState } from "react";
import { dayReadings } from "@/lib/rehearsal/reading-status";
import { MorningBrief } from "./morning-brief";
import { storyBranch, storyView } from "@/lib/rehearsal/story-view";
import { morningBrief, morningPath } from "@/lib/rehearsal/morning";
import { storyChoices } from "@/lib/rehearsal/choices";
import type { DailyResult } from "@/lib/rehearsal/daily";
import { directedPaths } from "@/lib/rehearsal/director-beats";
import type { Path } from "@/lib/rehearsal/writer-packet";
import { LessonSummary } from "./daily-panel";
import { Watch, type OpeningNote } from "./watch";
import { WriterPacket } from "./writer-packet";

export function DailyReview({ result, beatVersion, notes }: { result: DailyResult; beatVersion: number; notes?: OpeningNote[] }) {
  const { seed, run, day, id, runDate, project } = result;
  const branch = storyBranch(id);
  const story = useMemo(() => storyView(seed, run, day, branch), [seed, run, day, branch]);
  const brief = useMemo(() => {
    const saved = result.summary.morning;
    if (!saved) return morningBrief(seed, run, day);
    if (saved.characterReadings) return saved;
    return { ...saved, characterReadings: dayReadings(seed, run, day) };
  }, [result, seed, run, day]);
  const suggested = useMemo(() => morningPath(seed, run, day), [seed, run, day]);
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
      { label: "Scene question", paths: suggested ? [suggested] : [] },
      { label: "Director events · fiction", paths: directedPaths(run, seed) },
      { label: "Story openings", paths: [...shortlist, ...more].filter(p => !suggested || p.day !== suggested.day || p.actor !== suggested.actor || p.question !== suggested.question) },
      { label: "Director’s point of view", paths: follow },
    ].filter(group => group.paths.length);
  }, [run, seed, day, suggested]);
  const paths = groups.flatMap(group => group.paths);
  const morningIndex = suggested && suggested.question === brief.question ? paths.indexOf(suggested) : -1;
  const [choice, setChoice] = useState("");
  const path = choice ? paths[Number(choice)] : undefined;
  return (
    <>
      <MorningBrief branch={branch} warnings={story.warnings} day={day} date={runDate} brief={brief} note={result.summary.morning ? result.summary.note : undefined}
        onChoose={morningIndex >= 0 ? () => setChoice(String(morningIndex)) : undefined} />
      <div className="grid gap-2 text-sm">
        <p className="text-soft">{runDate} UTC · Saved through private Day {day} · Learning on.
          Later edits to the cast and director events leave this rehearsal unchanged.</p>
        <LessonSummary day={day} summary={result.summary} />
      </div>
      <Watch branch={branch} readingIssues={result.readingIssues} notes={notes} initialDay={day} seed={seed} path={run} baseline={run} />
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
