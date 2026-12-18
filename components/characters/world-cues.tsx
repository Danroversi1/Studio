"use client";
import { useState, useTransition } from "react";
import { findWorldCues } from "@/app/projects/[projectId]/room-actions";
import { decision, matchRule, stage, type Signals } from "@/lib/characters/world-cues";
import { viewAt, type Person, type Relationship } from "@/lib/characters/relationships";

type Props = {
  project: string;
  a: Person;
  b: Person;
  day: number;
  rows: Relationship[];
  premise: string;
  onUseCue: (cue: string) => void;
};
export function WorldCues({ project, a, b, day, rows, premise, onUseCue }: Props) {
  const [data, setData] = useState<Signals>();
  const [pending, start] = useTransition();
  const [error, setError] = useState(false);
  const [film, setFilm] = useState("");
  const [revealId, setRevealId] = useState<string>();
  const [story, setStory] = useState("");
  const [market, setMarket] = useState("");
  const [search, setSearch] = useState("");
  function load(id: string) {
    setRevealId(undefined);
    setFilm(id);
    setMarket("");
    setError(false);
    start(async () => {
      try {
        const result = await findWorldCues({ project, speaker: a.id, partner: b.id }, day, id || null);
        setData(result);
      } catch {
        setError(true);
        setData(undefined);
        setStory("");
      }
    });
  }
  const items = data?.items ?? [];
  const list = items.filter(
    (x) => x.kind !== "Market" && x.title.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const markets = items.filter((x) => x.kind === "Market");
  const selected = [...list.filter((x) => x.id === story), ...markets.filter((x) => x.id === market)];
  const tension = decision(a.name, b.name, viewAt(rows, a.id, b.id, day), viewAt(rows, b.id, a.id, day));
  const restricted = selected.find((i) => i.revealTo);
  const cue = stage(selected, "", revealId).trim();
  const combined = [premise.trim(), cue].filter(Boolean).join("\n");
  return (
    <section className="rounded-lg border border-line p-4 space-y-3">
      <div className="flex flex-wrap gap-3 items-center justify-between">
        <h4 className="font-medium">Bring the world into the scene</h4>
        <button
          type="button"
          className="btn"
          disabled={pending}
          onClick={() => {
            if (data) {
              setData(undefined);
              setStory("");
              setMarket("");
              setFilm("");
            } else load("");
          }}
        >
          {pending ? "Reading…" : data ? "Close sources" : "Browse sources"}
        </button>
      </div>
      {error && <p role="alert">Couldn’t verify these sources. Retry or write your own cue.</p>}
      {!data && (
        <p className="text-xs text-muted">
          Try a headline, an approved event or a change in market expectations. Browsing uses no AI.
        </p>
      )}
      {data && (
        <fieldset disabled={pending} className="space-y-3 min-w-0">
          <p className="text-xs text-muted">
            Day {day} · Shared feed cutoff {data.through} UTC. A protagonist’s routine feed runs one day behind.
            Reports and prices are hypothetical prompts for this take.
          </p>
          <input
            className="field w-full"
            type="search"
            placeholder="Filter by headline or event"
            aria-label="Filter sources"
            value={search}
            onChange={(e) => {
              setRevealId(undefined);
              setSearch(e.target.value);
              setStory("");
            }}
          />
          <label className="block">
            Approved events involving either character · Past week of reports
            <select
              className="field w-full"
              value={story}
              onChange={(e) => {
                setRevealId(undefined);
                setStory(e.target.value);
              }}
            >
              <option value="">{list.length ? "Choose a source (optional)" : "No matching sources"}</option>
              {list.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.kind === "Event" ? "Day " + x.date + " · Involving " + x.source : x.date + " · " + x.source} ·{" "}
                  {x.title}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            Compare with a Ticker
            <select className="field w-full" value={film} onChange={(e) => load(e.target.value)}>
              <option value="">No market</option>
              {data.films.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                  {f.id === project ? " (this film)" : ""}
                </option>
              ))}
            </select>
          </label>
          {film && (
            <>
              <p className="text-xs text-muted">
                Polymarket and Kalshi · Consecutive daily readings only.{" "}
                {film !== project &&
                  "Using a price copies its label and figures into this film’s cue. Sent cues stay in this film’s run log."}
              </p>
              {markets.length ? (
                <label className="block">
                  Daily move
                  <select className="field w-full" value={market} onChange={(e) => setMarket(e.target.value)}>
                    <option value="">Choose a market</option>
                    {markets.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.source} · {m.title}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <p>No recorded moves with readings on both days.</p>
              )}
            </>
          )}
          {!!selected.length && (
            <>
              <div className="bg-panel-2 p-3 space-y-2 rounded-md">
                <h5 className="eyebrow">Director notes · Excluded from the cue</h5>
                {data.marketNotes?.filter(n => n.series === market).map((n, i) => (
                  <p key={i} className="break-words">
                    <strong>{n.character === a.id ? a.name : b.name} · Linked stake ({n.weight})</strong>
                    <br />{n.body} · {n.meaning}
                  </p>
                ))}
                <p>{tension.why}</p>
                <p>Optional starting question · {tension.question}</p>
                {[a, b].map((who) => {
                  const match = selected.map((x) => matchRule(data.rules, who.id, x.title)).find(Boolean);
                  if (!match) return null;
                  return (
                    <p key={who.id}>
                      <strong>{who.name}</strong> · Possible rule match on “{match.terms.join("”, “")}”<br />
                      {match.rule.when_text} {match.rule.tend_text}
                    </p>
                  );
                })}
              </div>
              {restricted && (
                <div className="space-y-2">
                  <p>
                    {restricted.kind === "Event" ? "Event involving " + restricted.source : restricted.source} ·{" "}
                    {restricted.title}
                  </p>
                  <p className="text-xs text-muted">
                    We can’t assume {restricted.revealTo} knows this. The reveal applies only to this take. After
                    adding it, edit the shared text to remove it.
                  </p>
                  <label className="flex gap-2 items-center">
                    <input
                      type="checkbox"
                      checked={revealId === restricted.id}
                      onChange={(e) => setRevealId(e.target.checked ? restricted.id : undefined)}
                    />
                    Reveal this to {restricted.revealTo} in the scene
                  </label>
                </div>
              )}
              {cue && (
                <>
                  <h5 className="eyebrow">Shared cue preview</h5>
                  <p className="whitespace-pre-wrap break-words">{cue}</p>
                  {combined.length > 800 && (
                    <p role="alert">
                      The combined cue exceeds 800 characters. Shorten the existing cue or select fewer sources.
                    </p>
                  )}
                  <button
                    type="button"
                    className="btn"
                    disabled={combined.length > 800 || premise.endsWith(cue)}
                    onClick={() => onUseCue(combined)}
                  >
                    {premise.endsWith(cue)
                      ? "Added to cue"
                      : premise.trim()
                        ? "Append to shared cue"
                        : "Use shared cue"}
                  </button>
                </>
              )}
            </>
          )}
        </fieldset>
      )}
    </section>
  );
}
