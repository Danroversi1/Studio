"use client";
import { useRef, useState, useTransition } from "react";
import { proposeScene } from "@/app/projects/[projectId]/room-actions";
import { cueFor, triggers, type Seed } from "@/lib/characters/dilemmas";
import { activeValues, type Arc } from "@/lib/characters/room";

type Props = {
  project: string;
  character: string;
  name: string;
  day: number;
  arc: Arc;
  disabled: boolean;
  onCue: (text: string, record: (line: string) => void) => void;
};
export function SceneSeeds({ project, character, name, day, arc, disabled, onCue }: Props) {
  const values = activeValues(arc.beats, day);
  const events = triggers(arc, day);
  const [first, setFirst] = useState(""),
    [second, setSecond] = useState("");
  const [premise, setPremise] = useState(""),
    [seed, setSeed] = useState<Seed | null>(null);
  const [takes, setTakes] = useState<Partial<Record<"a" | "b", string>>>({});
  const generation = useRef(0);
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();
  const pair = first || second ? [first, second] : [];
  const invalid = pair.length > 0 && (!first || !second || first === second);
  function clear() {
    generation.current++;
    setTakes({});
    setSeed(null);
    setMessage("");
  }
  function find() {
    clear();
    start(async () => {
      try {
        const r = await proposeScene({ project, character }, day, { premise, pair });
        if ("error" in r) return setMessage(r.error);
        if ("reason" in r) return setMessage(r.reason);
        setSeed(r.seed);
      } catch {
        setMessage("Could not prepare the scene. Check the connection and try again.");
      }
    });
  }
  return (
    <details className="border border-line bg-panel-2 p-4">
      <summary className="cursor-pointer font-medium">Scene seeds · What would {name} risk?</summary>
      <fieldset disabled={disabled || pending} className="mt-4 space-y-3 min-w-0">
        <p className="text-sm">
          Explore a moment when two motives pull in different directions. Each path gives {name} something to
          protect and something to lose.
        </p>
        {values.length > 1 ? (
          <div className="grid gap-2 sm:grid-cols-2">
            {(["A", "B"] as const).map((letter, i) => (
              <label key={letter} className="min-w-0 text-xs text-muted">
                Commitment {letter}
                <select
                  className="field mt-1 w-full"
                  value={i ? second : first}
                  onChange={(e) => {
                    clear();
                    (i ? setSecond : setFirst)(e.target.value);
                  }}
                >
                  <option value="">Find automatically</option>
                  {values.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.body}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        ) : (
          <p className="text-xs text-muted">
            Studio can infer motives from the saved profile. Add two commitments to choose a specific pair.
          </p>
        )}
        {invalid && <p role="status">Choose two different commitments or leave both on automatic.</p>}
        {events.length > 0 && (
          <label className="block text-xs text-muted">
            Use a dated discovery, briefing or action
            <select
              className="field mt-1 w-full"
              value={events.includes(premise) ? premise : ""}
              onChange={(e) => {
                clear();
                setPremise(e.target.value);
              }}
            >
              <option value="">Latest available or your own premise</option>
              {events.map((evt, i) => (
                <option key={i} value={evt}>
                  {evt}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="block text-xs text-muted">
          What happens on day {day}?
          <textarea
            className="field mt-1 w-full"
            rows={2}
            maxLength={700}
            placeholder={events[0] || "Optional. Try a headline, a shift in market odds or a deadline."}
            value={premise}
            onChange={(e) => {
              clear();
              setPremise(e.target.value);
            }}
          />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn-primary" disabled={invalid} onClick={find}>
            {pending ? "Finding a dilemma…" : seed ? "Try another seed" : "Find a dilemma"}
          </button>
          <span className="text-xs text-muted">
            One Claude call · Logs a What if exercise. Leaves canon unchanged.
          </span>
        </div>
        {message && <p role="status">{message}</p>}
        {seed && (
          <article className="space-y-4 border-t border-line pt-4">
            <p className="eyebrow">Hypothetical scene · Day {day}</p>
            <h4 className="text-xl font-medium">{seed.question}</h4>
            <p>{seed.situation}</p>
            {seed.trigger && <p className="text-xs text-muted">Starting point · {seed.trigger}</p>}
            <div className="grid gap-3 md:grid-cols-2">
              {(["a", "b"] as const).map((side) => {
                const c = seed[side],
                  label = side.toUpperCase();
                return (
                  <section key={side} className="flex min-w-0 flex-col gap-3 border border-line bg-panel p-4">
                    <p className="eyebrow">
                      {label} · Protect {c.protect}
                    </p>
                    <p className="text-base">{c.action}</p>
                    <p>
                      <strong>Cost</strong> · {c.cost}
                    </p>
                    <details>
                      <summary className="cursor-pointer text-xs text-accent">
                        {c.source.label} · View evidence
                      </summary>
                      <p className="my-2 text-sm">{c.source.text}</p>
                      <p className="text-xs text-muted">The motive is a proposed interpretation.</p>
                    </details>
                    {takes[side] && (
                      <blockquote className="border-l-2 border-accent pl-3">
                        <span className="eyebrow">Take {label}</span>
                        <p>{takes[side]}</p>
                      </blockquote>
                    )}
                    <button
                      className="btn mt-auto"
                      type="button"
                      onClick={() => {
                        const current = generation.current;
                        onCue(cueFor(seed, side), (line) => {
                          if (current === generation.current) setTakes((prev) => ({ ...prev, [side]: line }));
                        });
                      }}
                    >
                      Rehearse {label}
                    </button>
                    <RuleDraft key={c.reaction} text={c.reaction} character={character} />
                  </section>
                );
              })}
            </div>
            <p className="text-xs text-muted">
              Choosing a path starts a fresh take and loads an editable cue. Send both to compare the first lines
              here. Dismissal leaves the run log intact.
            </p>
            <button type="button" className="btn" onClick={clear}>
              Dismiss seed
            </button>
          </article>
        )}
      </fieldset>
    </details>
  );
}
export function RuleDraft({ text, character }: { text: string; character: string }) {
  const [rule, setRule] = useState(text),
    [note, setNote] = useState("");
  function stage() {
    const event = new CustomEvent("studio:stage-reaction", { cancelable: true, detail: { character, rule } });
    const handled = !window.dispatchEvent(event);
    setNote(
      handled
        ? "Check the draft in How they react. Only Save rules applies it."
        : "No editable rules box available. You can copy the text.",
    );
  }
  return (
    <details className="border-t border-line pt-2">
      <summary className="cursor-pointer text-sm">Suggested reaction rule</summary>
      <input
        className="field my-2 w-full"
        aria-label="Suggested rule"
        value={rule}
        maxLength={300}
        onChange={(e) => {
          setRule(e.target.value);
          setNote("");
        }}
      />
      <button className="btn text-xs" type="button" disabled={rule.trim().length < 2 || rule.length > 300} onClick={stage}>
        Add to unsaved rules
      </button>
      {rule.length > 300 && <p role="alert">Shorten this rule to 300 characters before adding it.</p>}
      {note && (
        <p role="status" className="text-xs text-muted">
          {note}
        </p>
      )}
    </details>
  );
}
