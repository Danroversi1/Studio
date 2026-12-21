"use client";

import { useEffect, useRef, useState } from "react";
import { MAX_PLAYBACK_BYTES, parseTrialPlayback, type TrialPlayback } from "@/lib/rehearsal/trial-playback";

type Cast = readonly { id: string; name: string }[];

const label = {
  primary: "Primary run",
  control: "Matched control",
  sensitivity: "Sensitivity test",
  illustrative: "Illustration only",
};

function Player({ file, actors }: { file: TrialPlayback; actors: Cast }) {
  const [index, setIndex] = useState(0);
  const [position, setPosition] = useState(0);
  const [playing, setPlaying] = useState(false);
  const story = file.stories[index];
  const line = story.lines[position];
  const end = story.lines.length - 1;
  const name = actors.find(a => a.id === line.actor)!.name;

  useEffect(() => {
    if (!playing) return;
    const stop = () => setPlaying(false);
    // Leave enough time to read. Pause if the director leaves this tab.
    const timer = window.setTimeout(() => {
      if (position + 1 === end) stop();
      setPosition(position + 1);
    }, Math.max(6500, (line.text.length + line.title.length) * 65));
    document.addEventListener("visibilitychange", stop);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", stop);
    };
  }, [playing, position, end, line]);

  function seek(next: number) {
    setPlaying(false);
    setPosition(next);
  }

  return (
    <div className="mt-4 grid min-w-0 gap-4 border-t border-line pt-4">
      <div className="flex min-w-0 flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">{file.days} story days · Imported rehearsal</p>
          <h3 className="display text-3xl">{file.title}</h3>
        </div>
        {file.stories.length > 1 && (
          <label className="grid min-w-0 max-w-full gap-1 text-sm text-soft">
            Compare story paths
            <select className="field min-w-0 max-w-full sm:max-w-sm" value={index} onChange={event => {
              seek(0);
              setIndex(Number(event.currentTarget.value));
            }}>
              {file.stories.map((s, i) => (
                <option key={i} value={i}>{label[s.kind]} · {s.title}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div className="grid gap-4 bg-panel-2 p-4 sm:p-6">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className={index ? "badge bg-ember-soft text-ember" : "badge bg-accent-soft text-accent"}>
            {label[story.kind]}
          </span>
          <span className="text-soft">{story.title}</span>
        </div>
        <div className="grid gap-2" aria-live="polite" aria-atomic="true">
          <p className="eyebrow">Day {line.day} · {name}</p>
          <h4 className="display text-3xl sm:text-4xl">{line.title}</h4>
          <p className="max-w-2xl whitespace-pre-line">{line.text}</p>
        </div>
        {line.reason && (
          <details key={index + "-" + position} className="text-sm text-soft"
            onToggle={e => { if (e.currentTarget.open) setPlaying(false); }}>
            <summary className="cursor-pointer">Why this choice?</summary>
            <p className="mt-2">{line.reason}</p>
          </details>
        )}
        {end > 0 && (
          <div className="grid gap-2 border-t border-line pt-3">
            <div className="flex items-center gap-3">
              <input type="range" className="h-8 min-w-0 flex-1 accent-brand" min={0} max={end}
                aria-label="Story moment" aria-valuetext={`Moment ${position + 1} of ${end + 1}, day ${line.day}`}
                value={position} onChange={e => seek(Number(e.currentTarget.value))} />
              <p className="text-sm tabular-nums text-muted">{position + 1} / {end + 1}</p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <button type="button" className="btn" disabled={!position} onClick={() => seek(position - 1)}>
                Previous
              </button>
              <button type="button" className="btn-primary min-w-24" onClick={() => {
                if (position === end) setPosition(0);
                setPlaying(!playing);
              }}>
                {playing ? "Pause" : position === end ? "Replay" : "Play"}
              </button>
              <button type="button" className="btn" disabled={position === end} onClick={() => seek(position + 1)}>
                Next
              </button>
            </div>
          </div>
        )}
      </div>
      <details className="text-sm" onToggle={e => { if (e.currentTarget.open) setPlaying(false); }}>
        <summary className="cursor-pointer font-medium">Story summary{file.metrics && " and trial counts"}</summary>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          {(index ? [file.stories[0], story] : [story]).map(s => (
            <div key={s.kind}>
              <p className="font-medium">{label[s.kind]} · {s.title}</p>
              <p className="mt-1 text-soft">{s.summary}</p>
            </div>
          ))}
        </div>
        {file.metrics && (
          <>
            <p className="eyebrow mt-4">Across the trial</p>
            <dl className="divide-y divide-line">
              {file.metrics.map(({ label, value }, i) => (
                <div key={i} className="flex justify-between gap-3 py-2">
                  <dt className="text-soft">{label}</dt>
                  <dd className="font-medium tabular-nums">{value.toLocaleString("en-US")}</dd>
                </div>
              ))}
            </dl>
          </>
        )}
      </details>
    </div>
  );
}

export function TrialPlayer({ project, actors }: { project: string; actors: Cast }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<TrialPlayback>();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function open(source: File) {
    setError("");
    setLoading(true);
    try {
      if (source.size > MAX_PLAYBACK_BYTES) {
        setError("Choose a playback file of 2 MB or less.");
        return;
      }
      const json = new TextDecoder("utf-8", { fatal: true }).decode(await source.arrayBuffer());
      setFile(parseTrialPlayback(json, project, actors));
    } catch {
      setError("Choose a valid Studio playback JSON for this film and its current cast.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section aria-label="Private trial player" className="panel min-w-0 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-medium">Private trial player</h2>
          <p className="help">Open a playback JSON in this tab. Nothing is uploaded or applied to the film.</p>
        </div>
        <input ref={input} type="file" hidden accept=".json,application/json" onChange={event => {
          const source = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (source) void open(source);
        }} />
        {file ? (
          <button type="button" className="btn" onClick={() => setFile(undefined)}>Close playback</button>
        ) : (
          <button type="button" className="btn" disabled={loading} onClick={() => input.current?.click()}>
            {loading ? "Opening…" : "Open trial file"}
          </button>
        )}
      </div>
      {error && <p className="mt-3 text-sm text-danger" role="alert">{error}</p>}
      {file && <Player file={file} actors={actors} />}
    </section>
  );
}
