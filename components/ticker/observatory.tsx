"use client";
import Link from "next/link";
import { useState } from "react";
import { realDateOf } from "@/lib/knowledge/timeline";
import {
  compare,
  measure,
  prompts,
  privateAngle,
  rehearsal,
  themes,
  topics,
  type Topic,
  type Measured,
  type Watch,
  type Theme,
} from "@/lib/ticker/observatory";
import { relations } from "@/lib/ticker/market-stakes";

type Data = { day: number; story: string | null; through: string; rows: Watch[] };
const price = (n: number | undefined) => (n == null ? "—" : n + "%");
const change = (n: number | null) =>
  n == null ? "Missing reading" : n === 0 ? "Flat" : (n > 0 ? "+" : "") + n + " pp";
function Quote({ row }: { row: Measured }) {
  return (
    <div className="min-w-0 space-y-2 bg-panel-2 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="eyebrow">{topics[row.topic]}</p>
        <strong className="tabular-nums">{change(row.delta)}</strong>
      </div>
      <a
        href={row.url}
        target="_blank"
        rel="noopener noreferrer"
        className="block underline underline-offset-4"
      >
        {row.question} ↗
      </a>
      <p className="text-sm text-muted">
        {row.adapter} · Yes {price(row.before)} → {price(row.after)}
      </p>
      {row.delta !== null && (
        <div aria-hidden className="relative h-2 bg-panel-3">
          <div className="absolute inset-y-0 left-1/2 w-px bg-muted" />
          <div
            className="absolute inset-y-0 bg-accent"
            style={{ left: 50 + Math.min(0, row.delta) / 2 + "%", width: Math.abs(row.delta) / 2 + "%" }}
          />
        </div>
      )}
    </div>
  );
}
function Scene({
  project,
  theme,
  reverse,
  rows,
}: {
  project: string;
  theme: Theme;
  reverse: boolean;
  rows: Measured[];
}) {
  const people = new Map<string, Measured["interests"]>();
  for (const row of rows)
    for (const s of row.interests) {
      const existing = people.get(s.character_id) ?? [];
      if (!existing.some((x) => x.id === s.id && x.relation === s.relation)) existing.push(s);
      people.set(s.character_id, existing);
    }
  const ids = [...people.keys()];
  const query = new URLSearchParams({ exercise: theme, variant: reverse ? "reverse" : "forward" });
  if (ids.length === 1) query.set("first", ids[0]);
  if (ids.length === 2) {
    query.set("first", ids[0]);
    query.set("second", ids[1]);
  }
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <div className="space-y-3">
        <h3 className="eyebrow">Private stakes and possible readings · Director only</h3>
        {!ids.length && (
          <p className="help">
            Link a character stake in the market library to see who has something to gain or lose.
          </p>
        )}
        {[...people].map(([id, stakes]) => (
          <div key={id}>
            <Link className="font-medium underline" href={`/projects/${project}/items/${id}`}>
              {stakes[0].name}
            </Link>
            {stakes.map((s) => (
              <div className="mt-1 text-sm" key={s.id + s.relation}>
                <span className="text-muted">
                  {s.weight > 0 ? "Wants" : s.weight < 0 ? "Fears" : "Neutral"} ({s.weight}) ·{" "}
                  {relations[s.relation]}
                </span>
                <p>{s.body}</p>
                <p className="text-accent mt-1">Try · {privateAngle(theme, s)}</p>
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="space-y-3 p-4 bg-accent-soft">
        <h3 className="eyebrow">Hypothetical scene</h3>
        <p className="text-lg">{rehearsal(theme, reverse)}</p>
        {ids.length === 2 && (
          <p className="text-sm">
            Ask {people.get(ids[0])![0].name} to defend a decision. What would {people.get(ids[1])![0].name}{" "}
            insist on before agreeing?
          </p>
        )}
        <Link href={`/projects/${project}/connections/relationships?${query}`} className="btn-primary">
          Take to rehearsal →
        </Link>
        <p className="text-xs text-muted">
          Only the fictional question and cast selection travel. Review the cue before starting. No change to
          mood or history.
        </p>
      </div>
    </div>
  );
}
function Panel({ project, result }: { project: string; result: ReturnType<typeof compare> }) {
  const { theme, pairs, left, right } = result,
    spec = prompts[theme];
  const [index, setIndex] = useState(0);
  const pair = pairs[index] ?? pairs[0];
  const live = pair?.direction;
  const rows = pair ? [pair.a, pair.b] : [...left, ...right].slice(0, 1);
  return (
    <section className="panel space-y-4 p-4 sm:p-6">
      <header className="flex justify-between gap-3 flex-wrap items-center">
        <h2 className="display text-2xl">{spec.title}</h2>
        <strong className={live ? "text-accent" : "text-muted"}>
          {!pair
            ? "Incomplete watch"
            : live === "forward"
              ? "Pattern detected"
              : live === "reverse"
                ? "Reverse pattern"
                : pair.strength === null
                  ? "Awaiting readings"
                  : "No signal"}
        </strong>
      </header>
      <p className="text-sm">Watch for · {spec.pattern}</p>
      {pairs.length > 1 && (
        <label className="block text-sm">
          Compare markets · strongest signal first
          <select className="field mt-1" value={index} onChange={(e) => setIndex(Number(e.target.value))}>
            {pairs.map(({ a, b, direction }, i) => (
              <option key={a.id + b.id} value={i}>
                {direction ? "● " : ""}
                {a.question} / {b.question}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="grid gap-2 md:grid-cols-2">
        {rows.map((row) => (
          <Quote key={row.id} row={row} />
        ))}
        {!pair && (
          <p className="help p-4">
            Choose a market for{" "}
            {[!left.length && topics[spec.left], !right.length && topics[spec.right]]
              .filter(Boolean)
              .join(" and ")}{" "}
            in the watchlist below.
          </p>
        )}
      </div>
      <p className="help">
        {spec.caution} {live === "reverse" && "Both moves run in the reverse direction of the watch."}
      </p>
      <Scene project={project} theme={theme} reverse={live === "reverse"} rows={rows} />
    </section>
  );
}
export function Observatory({ project, data }: { project: string; data: Data }) {
  const [days, setDays] = useState<1 | 7>(1);
  const [changes, setChanges] = useState<Record<string, Topic>>({});
  const rows = data.rows.map((r) => measure({ ...r, topic: changes[r.id] ?? r.topic }, data.through, days));
  const results = themes.map((t) => compare(t, rows)).sort((a, b) => b.signal - a.signal);
  const ready = rows.filter((r) => r.delta !== null).length;
  const signals = results.filter((r) => r.signal >= 1).length;
  return (
    <div className="space-y-5">
      <div className="panel p-4 space-y-3">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <div>
            <p className="eyebrow">Director research · UTC</p>
            <p className="text-lg">
              {realDateOf(1 - days, data.through)} → {data.through}
            </p>
          </div>
          <div className="flex gap-2">
            {([1, 7] as const).map((n) => (
              <button
                key={n}
                aria-pressed={days === n}
                className={days === n ? "btn-primary" : "btn"}
                onClick={() => setDays(n)}
              >
                {n === 1 ? "Daily" : "7 days"}
              </button>
            ))}
          </div>
        </div>
        <div className="flex gap-x-8 gap-y-2 flex-wrap border-y border-line py-3 text-sm">
          <strong>
            {signals} of {themes.length} patterns active
          </strong>
          <span>
            {ready} of {rows.length} markets comparable
          </span>
          <a href="#watchlist" className="underline">
            Review watchlist ↓
          </a>
        </div>
        <p className="help">
          Story day {data.day} · {data.story ?? "No anchor date"}. Current prices stay outside character
          knowledge. Each side must move at least 1 percentage point (pp) in the specified direction or both
          in reverse. A dash means a missing reading.
        </p>
      </div>
      {!rows.length ? (
        <p>Follow a market in the Ticker library to begin.</p>
      ) : (
        results.map((r) => (
          <Panel key={r.theme + days + JSON.stringify(changes)} result={r} project={project} />
        ))
      )}
      <section className="panel p-4 space-y-3" id="watchlist">
        <h2 className="display text-2xl">Watchlist</h2>
        <p className="help">
          Topics are suggestions based on the question. Adjust them for this visit. Reload to reset and fetch
          fresh readings. Paused and past-date markets are omitted.
        </p>
        {rows.map((row) => (
          <div
            className="grid gap-2 items-center sm:grid-cols-[1fr_9rem_15rem] border-t border-line py-3 text-sm"
            key={row.id}
          >
            <a href={row.url} target="_blank" rel="noopener noreferrer">
              {row.question} ↗
            </a>
            <span className="tabular-nums">
              {price(row.before)} → {price(row.after)}
            </span>
            <select
              className="field"
              aria-label={"Topic for " + row.question}
              value={row.topic}
              onChange={(e) => setChanges({ ...changes, [row.id]: e.target.value as Topic })}
            >
              {Object.entries(topics).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
        ))}
      </section>
    </div>
  );
}
