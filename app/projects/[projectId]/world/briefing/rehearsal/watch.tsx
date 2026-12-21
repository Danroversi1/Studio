"use client";

import { useMemo, useState } from "react";
import type { Run, Seed } from "@/lib/rehearsal/types";
import { watchTimeline, type WatchMoment } from "@/lib/rehearsal/watch";

type Props = {
  seed: Seed;
  path: Run;
  baseline: Run;
  initialDay?: number;
  onExplore?: (day: number, actor: string) => void;
};

function Moment({ row, first, inspect }: { row: WatchMoment; first: boolean; inspect?: () => void }) {
  return (
    <details open={first} className="border-t border-line py-3">
      <summary className="cursor-pointer">
        <span className="font-medium">{row.action}</span>
        <span className="ml-2 text-sm tabular-nums text-soft">
          Stress {row.before} → {row.stress}
          {row.crossing && <span className="text-ember"> · Breaking point crossed</span>}
        </span>
      </summary>
      <div className="mt-2 grid gap-2 pl-4 text-sm text-soft">
        {row.reading.length > 0 ? (
          <div className="grid gap-1 border-l-2 border-brand pl-3">
            <p className="eyebrow">{row.name} · private interpretation</p>
            {row.reading.map((line, i) => <p key={i}>{line}</p>)}
          </div>
        ) : row.aim && <p><strong>At stake</strong> · {row.aim}</p>}
        {row.task && <p>{row.task}</p>}
        {row.reason && <p><strong>Why</strong> · {row.reason}</p>}
        {row.encounters.length > 0 && <p>Encounter with {row.encounters.join(", ")}</p>}
        {row.learned.map((line, i) => <p key={i}>{line}</p>)}
        {row.lessons.length > 0 && (
          <div className="grid gap-1 border-l-2 border-brand pl-3">
            <p className="eyebrow">What {row.name} learned</p>
            {row.lessons.map((line, i) => <p key={i}>{line}</p>)}
          </div>
        )}
        {row.ratings.map((rating, i) => (
          <p key={i} className="font-medium tabular-nums text-text">
            {row.name}’s trust in {rating.name} · {rating.before} → {rating.after}
          </p>
        ))}
        {row.differences.length > 0 && (
          <div className="grid gap-1 bg-panel-2 p-3">
            <p className="eyebrow">Without director events</p>
            {row.differences.map((line, i) => <p key={i}>{line}</p>)}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p>Happiness {row.happiness}</p>
          {inspect && <button type="button" className="chip" onClick={inspect}>Explore {row.name}’s day →</button>}
        </div>
      </div>
    </details>
  );
}

export function Watch({ seed, path, baseline, initialDay, onExplore }: Props) {
  const [actor, setActor] = useState("");
  const [filter, setFilter] = useState(initialDay === undefined ? "key" : "all");
  const [selected, setSelected] = useState<number | undefined>(initialDay);
  const timeline = useMemo(() => watchTimeline(seed, path, baseline), [seed, path, baseline]);
  const directed = path !== baseline && timeline.some(d => d.rows.some(r => r.events.length));
  const mode = !directed && filter === "changes" ? "key" : filter;
  const days = timeline.map(({ day, rows }) => ({
    day,
    rows: rows.filter(r => (!actor || r.actor === actor) &&
      (mode === "all" || (mode === "changes" ? r.differences.length > 0 : r.important))),
  })).filter(d => d.rows.length);
  const current = days.find(d => d.day === selected) ?? days.find(d => d.rows.some(r => r.events.length)) ?? days[0];
  const index = days.indexOf(current);
  const lead = current?.rows.find(r => r.events.length) ?? current?.rows[0];
  const events = new Map(current?.rows.flatMap(r => r.events.map(b => [b.id, b] as const)));
  const name = (id: string) => seed.actors.find(a => a.id === id)?.name ?? "Unknown character";
  return (
    <section aria-label="Watch rehearsal" className="panel grid min-w-0 gap-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="display text-3xl">Watch</h2>
          <p className="help">Follow the rehearsal one story day at a time.</p>
        </div>
        <div className="flex min-w-0 flex-wrap gap-3">
          <label className="grid min-w-0 max-w-full gap-1 text-sm text-muted">
            Follow
            <select className="field" value={actor} onChange={e => setActor(e.target.value)}>
              <option value="">Whole cast</option>
              {seed.actors.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm text-muted">
            Show
            <select className="field" value={mode} onChange={e => setFilter(e.target.value)}>
              <option value="key">Key moments</option>
              <option value="all">Every day</option>
              {directed && <option value="changes">Differences only</option>}
            </select>
          </label>
        </div>
      </div>
      {current ? (
        <>
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            <button type="button" className="btn" disabled={index <= 0}
              onClick={() => setSelected(days[index - 1].day)}>← Previous</button>
            <select className="field order-first min-w-0 flex-1 basis-full sm:order-none sm:basis-48" aria-label="Watch story day"
              value={current.day} onChange={e => setSelected(Number(e.target.value))}>
              {days.map(d => <option key={d.day} value={d.day}>
                Day {d.day} · {d.rows.find(r => r.events.length)?.events[0].text ?? d.rows[0].action}
              </option>)}
            </select>
            <button type="button" className="btn" disabled={index === days.length - 1}
              onClick={() => setSelected(days[index + 1].day)}>Next →</button>
          </div>
          <div className="min-w-0 break-words" key={current.day}>
            <p className="eyebrow mb-3" aria-live="polite">
              Day {current.day} · {index + 1} of {days.length} days in view
            </p>
            {[...events.values()].map(event => (
              <div key={event.id} className="mb-3 border-l-2 border-brand bg-accent-soft p-3">
                <p className="eyebrow">Director event · Fiction · {event.actors.map(name).join(", ")} · Intensity {event.intensity}/3</p>
                <p className="mt-1 whitespace-pre-line">{event.text}</p>
              </div>
            ))}
            {current.rows.map(row => <Moment key={row.actor} row={row} first={row === lead}
              inspect={onExplore && (() => onExplore(current.day, row.actor))} />)}
          </div>
        </>
      ) : (
        <p className="help" role="status">
          {mode === "changes" ? "No differences for this selection." : "No key moments for this selection."}
          {" "}<button type="button" className="link-accent" onClick={() => setFilter("all")}>Show every day</button>
        </p>
      )}
    </section>
  );
}
