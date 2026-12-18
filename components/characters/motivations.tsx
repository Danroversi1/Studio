"use client";
import { useState, useTransition } from "react";
import { findConflict, openMotives } from "@/app/projects/[projectId]/room-actions";
import type { Seed } from "@/lib/characters/dilemmas";
import { automatic, type Options, type Positions } from "@/lib/characters/motivations";
import type { Pair, Person } from "@/lib/characters/relationships";

type Props = {
  pair: Pair;
  day: number;
  premise: string;
  a: Person;
  b: Person;
  focus: Positions;
  onFocus: (next: Positions) => void;
  start: ReturnType<typeof useTransition>[1];
  onCue: (cue: string) => void;
};
export function Motivations({ pair, day, premise, a, b, focus, onFocus, start, onCue }: Props) {
  const [options, setOptions] = useState<Options>();
  const [seed, setSeed] = useState<Seed>();
  const [message, setMessage] = useState("");
  function open() {
    setMessage("");
    start(async () => {
      try {
        setOptions(await openMotives(pair, day));
      } catch {
        setMessage("Couldn’t load the dated motivations. You can still rehearse normally.");
      }
    });
  }
  function explore() {
    setMessage("");
    setSeed(undefined);
    start(async () => {
      try {
        const result = await findConflict(pair, day, premise, focus);
        if ("error" in result) setMessage(result.error);
        else if ("reason" in result) setMessage(result.reason);
        else {
          const selected = result.seed;
          if (
            !selected ||
            !(["a", "b"] as const).every((side) =>
              options?.[side].some(
                (x) =>
                  x.text === selected[side].source.text &&
                  x.label === selected[side].source.label &&
                  x.root === selected[side].source.root,
              ),
            )
          ) {
            setMessage("The sources changed. Clear direction and reopen motivations.");
            return;
          }
          setSeed(selected);
        }
      } catch {
        setMessage("Couldn’t check the scene. Your cue and selections are intact.");
      }
    });
  }
  const proposal =
    seed && (seed.trigger === premise || [seed.trigger.trim(), seed.question].join("\n") === premise)
      ? seed
      : undefined;
  const withQuestion = proposal ? [proposal.trigger.trim(), proposal.question].join("\n") : "";
  return (
    <section className="border border-line rounded-lg p-4 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h4 className="font-medium">What’s at stake?</h4>
        <button
          type="button"
          className="btn"
          onClick={() => {
            if (!options) return open();
            setOptions(undefined);
            setSeed(undefined);
            setMessage("");
            onFocus(automatic);
          }}
        >
          {options ? "Clear direction" : "Choose motivations"}
        </button>
      </div>
      <p className="text-xs text-muted">
        Give each character a private priority for this take. Choosing one is free. Each speaker gets only their
        own direction.
      </p>
      {options && (
        <>
          <div className="grid gap-3 md:grid-cols-2">
            {(["a", "b"] as const).map((side) => {
              const who = side === "a" ? a : b;
              const selected = focus[side];
              const index = options[side].findIndex(
                (x) => x.label === selected?.label && x.text === selected.text && x.root === selected.root,
              );
              return (
                <div key={side} className="min-w-0 space-y-2">
                  <label className="block">
                    {who.name}’s priority
                    <select
                      className="field w-full"
                      value={index}
                      onChange={(e) => {
                        setSeed(undefined);
                        setMessage("");
                        onFocus({ ...focus, [side]: options[side][Number(e.target.value)] ?? null });
                      }}
                    >
                      <option value={-1}>Open choice</option>
                      {options[side].map((x, i) => (
                        <option key={i} value={i}>
                          {x.label} · {x.text}
                        </option>
                      ))}
                    </select>
                  </label>
                  {!options[side].length && <p>Add a commitment, desire, belief or fear for {who.name} first.</p>}
                  {selected && (
                    <p className="text-xs break-words">
                      {selected.label} · {selected.text}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
          <p className="text-xs text-muted">
            Find a decision they can’t both win. Open choices let Claude suggest a priority from the sources above.
            The comparison reads both sides, uses one call from the film’s AI budget and stays in the run log.
          </p>
          <button
            type="button"
            className="btn"
            disabled={!premise.trim() || !options.a.length || !options.b.length}
            onClick={explore}
          >
            Find the conflict · 1 AI call
          </button>
          {!premise.trim() && <p className="text-xs text-muted">Add a shared scene cue above first.</p>}
          {proposal && (
            <div className="bg-panel-2 rounded-md p-4 space-y-3">
              <h5 className="eyebrow">Director’s proposal · Outside the shared cue</h5>
              <p>{proposal.situation}</p>
              <p className="text-base font-medium">{proposal.question}</p>
              <div className="grid gap-4 md:grid-cols-2">
                {(["a", "b"] as const).map((side) => {
                  const x = proposal[side];
                  return (
                    <div className="space-y-2 min-w-0 break-words" key={side}>
                      <h5 className="font-medium">{side === "a" ? a.name : b.name}</h5>
                      <p>
                        <strong>Protects</strong> {x.protect}
                      </p>
                      <p>
                        <strong>Action</strong> {x.action}
                      </p>
                      <p>
                        <strong>Cost</strong> {x.cost}
                      </p>
                      <p>
                        <strong>Performance</strong> {x.reaction}
                      </p>
                      <details>
                        <summary className="cursor-pointer text-xs text-muted">{x.source.label}</summary>
                        <p>{x.source.text}</p>
                      </details>
                    </div>
                  );
                })}
              </div>
              <p className="text-xs text-muted">
                Use the cited priorities privately. Only add the question if both characters can hear it. You can
                edit the cue before speaking.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn"
                  onClick={() => onFocus({ a: proposal.a.source, b: proposal.b.source })}
                >
                  Use both priorities
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={withQuestion.length > 800 || withQuestion === premise}
                  onClick={() => {
                    onFocus({ a: proposal.a.source, b: proposal.b.source });
                    onCue(withQuestion);
                  }}
                >
                  Use priorities and share question
                </button>
              </div>
              {withQuestion.length > 800 && (
                <p>The question would exceed the 800-character limit. You can still use the priorities.</p>
              )}
            </div>
          )}
        </>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
