"use client";

import { useState } from "react";
import type { CastContext } from "@/lib/characters/cast-context";
import type { Backdrop, Signal } from "@/lib/society/backdrop";

const regions = { US: "United States", EU: "EU / euro area" };
const trends = { better: "↑ Improving", worse: "↓ Worsening", steady: "→ Steady", mixed: "Mixed" };
const date = (iso: string, month = false) =>
  new Date(iso + "T00:00:00Z").toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "short",
    year: "numeric",
    day: month ? undefined : "numeric",
  });

function Finding({ signal }: { signal: Signal }) {
  const { sources, level } = signal;
  if (!sources.length) return <p className="help">No verified reading for this theme by this date.</p>;
  return (
    <div className="grid content-start gap-2 text-sm">
      {level && (
        <p>
          <strong>{level}</strong>
          <span className="text-muted"> · Compared with up to ten years of survey history</span>
        </p>
      )}
      {sources.map((s) => (
        <div key={s.detail}>
          <p>{s.detail}</p>
          <p className="mt-1 text-xs text-muted">
            <a className="text-accent underline" target="_blank" rel="noopener noreferrer" href={s.url}>
              {s.publisher} ↗
            </a>{" "}
            · {date(s.period, true)} survey ·{" "}
            {s.firstRecorded ? (
              <>
                First recorded {date(s.firstRecorded)} · Revision recorded {date(s.date)}
              </>
            ) : (
              <>
                {s.basis} {date(s.date)}
              </>
            )}
          </p>
        </div>
      ))}
    </div>
  );
}

function Character({ person }: { person: CastContext }) {
  const [selection, setSelection] = useState("");
  const { previous, concerns } = person;
  const focus = concerns.find((c) => c.title === selection) ?? concerns[0];
  return (
    <div className="grid min-w-0 gap-2 text-sm">
      <p className="tabular-nums">
        Stress{" "}
        <strong>
          {previous && previous.stress + " → "}
          {person.stress}
        </strong>
        {" · "}Happiness{" "}
        <strong>
          {previous && previous.happiness + " → "}
          {person.happiness}
        </strong>
        <span className="block text-xs text-muted">
          {previous ? "Previous close → current scores" : "Day 1 · Current scores"}
        </span>
      </p>
      {focus ? (
        <>
          {concerns.length > 1 && (
            <select
              className="field min-w-0"
              aria-label="Compare an active concern"
              value={focus.title}
              onChange={(e) => setSelection(e.target.value)}
            >
              {concerns.map((c) => (
                <option key={c.title} value={c.title}>
                  {c.title}
                </option>
              ))}
            </select>
          )}
          <p className="break-words">
            <span className="text-xs text-muted">
              {focus.kind} · {focus.intensity}/100
            </span>
            <br />
            {focus.title}
          </p>
        </>
      ) : (
        <p className="help">No active concerns on this day.</p>
      )}
    </div>
  );
}

export function Society({ data, cast }: { data: Backdrop; cast: CastContext[] | null }) {
  const [area, setArea] = useState(data.regions[0]);
  const [topic, setTopic] = useState(data.signals.find((s) => s.sources.length)?.theme ?? "jobs");
  const [who, setWho] = useState("");
  const region = data.regions.includes(area) ? area : data.regions[0];
  const group = data.signals.filter((s) => s.region === region);
  const signal = group.find((s) => s.theme === topic) ?? group[0];
  const person = cast?.find((c) => c.character === who);
  return (
    <section aria-labelledby="society-title" className="panel grid gap-3 p-4 sm:p-5">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="display text-2xl" id="society-title">
            Society’s mood
          </h2>
          <p className="text-xs text-muted">Through {date(data.through)} · Monthly trends · Read only</p>
        </div>
        <div role="group" aria-label="Compare a region" className="flex flex-wrap gap-1">
          {data.regions.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={region === r}
              className={"btn px-3 " + (region === r ? "border-brand bg-accent-soft" : "")}
              onClick={() => setArea(r)}
            >
              {regions[r]}
            </button>
          ))}
        </div>
      </header>
      {data.archiveOnly && (
        <p className="help" role="status">
          Survey history is unavailable. Only dated releases are shown.
        </p>
      )}
      <div role="group" aria-label="Survey theme" className="grid grid-cols-2 gap-1 sm:grid-cols-4">
        {group.map((s) => (
          <button
            key={s.theme}
            type="button"
            aria-pressed={signal.theme === s.theme}
            onClick={() => setTopic(s.theme)}
            className={
              "border-b-2 p-2 text-left hover:bg-panel-3 " +
              (signal.theme === s.theme ? "border-brand bg-accent-soft" : "border-line")
            }
          >
            <span className="block text-xs text-soft">{s.label}</span>
            <span className="text-sm font-semibold">
              {s.trend ? trends[s.trend] : s.sources.length ? "No prior month" : "No reading"}
            </span>
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div aria-live="polite">
          <p className="eyebrow mb-1">
            {regions[region]} · {signal.label}
          </p>
          <Finding signal={signal} />
        </div>
        <div className="grid min-w-0 content-start gap-2 border-t border-line pt-3 md:border-l md:border-t-0 md:pl-4 md:pt-0">
          {cast?.length ? (
            <>
              <select
                className="field min-w-0"
                aria-label="Compare a character"
                value={who}
                onChange={(e) => setWho(e.target.value)}
              >
                <option value="">Compare a character…</option>
                {cast.map((c) => (
                  <option key={c.character} value={c.character}>
                    {c.name}
                  </option>
                ))}
              </select>
              {person ? (
                <>
                  <Character person={person} key={person.character} />
                  {signal.sources.length > 0 && (
                    <p className="help">
                      Where might {person.name} see {signal.label.toLowerCase()} differently from the people
                      surveyed?
                    </p>
                  )}
                </>
              ) : (
                <p className="help">Whose experience runs against the public mood?</p>
              )}
            </>
          ) : (
            <p className="help">Character comparisons couldn’t load. Review scores below.</p>
          )}
        </div>
      </div>
      <p className="text-xs text-muted">
        Comparisons leave scores, approval selections and character knowledge unchanged.
      </p>
    </section>
  );
}
