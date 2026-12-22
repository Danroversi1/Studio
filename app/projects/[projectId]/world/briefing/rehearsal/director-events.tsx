"use client";

import { useState } from "react";
import { INTENSITY_LABEL } from "@/lib/sim/rules";
import { DAYS, type Actor, type Seed } from "@/lib/rehearsal/types";
import {
  impact, playableBeats, READINGS, validateBeats, type BeatChange, type BeatLink, type DirectorBeat,
} from "@/lib/rehearsal/director-beats";

type Strength = DirectorBeat["intensity"];

function pressure(strength: Strength, reading?: BeatLink["reading"]) {
  const { stress, happiness } = impact(strength, reading);
  const sign = (n: number) => n > 0 ? "+" + n : String(n);
  return "Stress " + sign(stress) + " · Happiness " + sign(happiness);
}

function StakePicker({ actor, offset, strength }: { actor: Actor; offset: number; strength: Strength }) {
  const [concern, setConcern] = useState("");
  const [reading, setReading] = useState<BeatLink["reading"] | "">("");
  const active = actor.concerns.filter(c => c.intensity - offset * c.fade > 0);
  const selected = active.find(c => c.id === concern);
  return (
    <fieldset className="grid min-w-0 gap-2 border-t border-line pt-2">
      <legend className="pr-2 font-medium">{actor.name}</legend>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <label className="grid min-w-0 gap-1">What’s at stake for {actor.name}?
          <select className="field min-w-0" name={"concern-" + actor.id} value={concern}
            onChange={e => { setConcern(e.target.value); setReading(""); }}>
            <option value="">General pressure</option>
            {concern && !selected && <option value={concern}>Inactive on this day · choose again</option>}
            {active.map(c => <option value={c.id} key={c.id}>{c.title}</option>)}
          </select>
        </label>
        {concern && (
          <label className="grid min-w-0 gap-1">How does {actor.name} read it?
            <select name={"reading-" + actor.id} className="field min-w-0" required value={reading}
              onChange={e => setReading(e.target.value as BeatLink["reading"])}>
              <option value="">Choose a reading</option>
              {Object.entries(READINGS).map(([id, title]) => <option key={id} value={id}>{title}</option>)}
            </select>
          </label>
        )}
      </div>
      {!active.length && <p className="help">No active concerns for {actor.name} on this day.</p>}
      {selected?.stake && <p className="help">Stake · {selected.stake}</p>}
      {selected?.commitment && <p className="help">Commitment · {selected.commitment}</p>}
      {concern && (
        <label className="grid min-w-0 gap-1">What connects this to {actor.name}? (optional)
          <input className="field min-w-0" name={"detail-" + actor.id} maxLength={160}
            placeholder="The team relied on my reassurance." />
        </label>
      )}
      {selected && reading && <p className="text-accent">{actor.name} · {pressure(strength, reading)}</p>}
    </fieldset>
  );
}

export function DirectorEvents({ seed, events, onChange, unavailable, pending }: {
  seed: Seed;
  events: DirectorBeat[];
  onChange: (change: BeatChange) => Promise<string>;
  unavailable?: boolean;
  pending: boolean;
}) {
  const first = seed.day + (seed.actors.every(a => a.scored) ? 1 : 0);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [strength, setStrength] = useState<Strength>(2);
  const [day, setDay] = useState(first);
  const [people, setPeople] = useState<string[]>([]);
  const disabled = pending || unavailable;

  async function save(change: BeatChange) {
    if (disabled) return;
    setError("");
    try {
      const message = await onChange(change);
      if (message) setError(message);
      else if ("add" in change) setOpen(false);
    } catch {
      setError("Studio couldn’t confirm the save. Check the saved events before trying again.");
    }
  }

  function add(data: FormData) {
    const actors = data.getAll("actors").map(String);
    const links: BeatLink[] = actors.flatMap(actor => {
      const concern = String(data.get("concern-" + actor) ?? "");
      if (!concern) return [];
      const reading = data.get("reading-" + actor) as BeatLink["reading"];
      const detail = String(data.get("detail-" + actor) ?? "").trim();
      return [{ actor, concern, reading, ...(detail && { detail }) }];
    });
    const beat: DirectorBeat = {
      id: crypto.randomUUID(), origin: "director", basis: "fiction",
      text: String(data.get("event") ?? "").trim(),
      day: Number(data.get("day")), actors, intensity: strength,
      ...(links.length > 0 && { links }),
    };
    // Unavailable links stay visible and removable without blocking an unrelated new beat.
    const problem = validateBeats(seed, [...playableBeats(seed, events), beat]);
    if (problem) return setError(problem);
    void save({ add: beat });
  }

  return (
    <section className="panel grid min-w-0 gap-3 p-5 sm:p-7" aria-labelledby="director-events" aria-busy={pending}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="display text-3xl" id="director-events">Director events</h2>
        <button type="button" className="btn-primary" disabled={disabled} aria-expanded={open} onClick={() => {
          setError(""); setPeople([]); setDay(first); setStrength(2); setOpen(!open);
        }}>
          {open ? "Cancel" : "Add event"}
        </button>
      </div>
      <p className="help">Studio saves these fictional events with the rehearsal starting on Day {seed.day}.
        They stay outside the film’s approved history. Remove an event to see what changes.</p>
      {unavailable && <p role="alert" className="text-warn">Saved events are unavailable. You can still watch the rehearsal.
        Reload before adding or removing events.</p>}
      {open && (
        <form className="min-w-0 text-sm" onSubmit={e => { e.preventDefault(); add(new FormData(e.currentTarget)); }}>
          <fieldset className="grid min-w-0 gap-4" disabled={disabled}>
            <label className="grid min-w-0 gap-1">
              What happens?
              <textarea name="event" className="field" rows={2} maxLength={600} required
                placeholder="A plane disappears from the tower’s radar." />
            </label>
            <div className="flex flex-wrap gap-4">
              <label className="grid gap-1">Story day
                <input className="field w-28" type="number" name="day" required min={seed.day} max={seed.day + DAYS - 1}
                  defaultValue={first} onChange={e => setDay(Number(e.target.value) || first)} />
              </label>
              <label className="grid gap-1">Impact
                <select className="field" value={strength} onChange={e => setStrength(Number(e.target.value) as Strength)}>
                  {([1, 2, 3] as const).map(level => <option value={level} key={level}>{INTENSITY_LABEL[level]}</option>)}
                </select>
              </label>
              <p className="self-end pb-2 text-soft">Base pressure · {pressure(strength)}</p>
            </div>
            <fieldset className="min-w-0">
              <legend className="mb-1 font-medium">Who experiences it?</legend>
              <div className="flex flex-wrap gap-x-4">
                {seed.actors.map(a => (
                  <label className="flex min-h-10 items-center gap-2" key={a.id}>
                    <input type="checkbox" name="actors" value={a.id} checked={people.includes(a.id)}
                      onChange={e => setPeople(e.target.checked ? [...people, a.id] : people.filter(id => id !== a.id))} />{a.name}
                  </label>
                ))}
              </div>
            </fieldset>
            <p className="help">Choose a concern to shape each person’s response, or leave general pressure on.
              This replaces their usual cue or recovery for the day.</p>
            {seed.actors.filter(a => people.includes(a.id)).map(a => (
              <StakePicker key={a.id} actor={a} offset={day - seed.day} strength={strength} />
            ))}
            <button className="btn-primary w-fit" type="submit">{pending ? "Saving…" : "Save and rehearse"}</button>
          </fieldset>
        </form>
      )}
      {error && <p role="alert" className="text-danger">{error}</p>}
      <ul aria-live="polite" className="min-w-0 divide-y divide-line">
        {events.map(b => {
          const problem = validateBeats(seed, [b]);
          return (
            <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
              <div className="min-w-0 flex-1 basis-56 break-words">
                <p className="eyebrow">Day {b.day} · Director beat · Fiction · {INTENSITY_LABEL[b.intensity]}</p>
                <p>{b.text}</p>
                {b.actors.map(id => {
                  const actor = seed.actors.find(a => a.id === id);
                  const link = b.links?.find(l => l.actor === id);
                  const concern = actor?.concerns.find(c => c.id === link?.concern);
                  return <p className="help" key={id}>
                    {actor?.name ?? "Unavailable character"} · {link
                      ? [concern?.title ?? "Unavailable concern", READINGS[link.reading], link.detail].filter(Boolean).join(" · ")
                      : "General pressure"}
                  </p>;
                })}
                {problem && <p className="text-sm text-warn">Excluded from this run · {problem}</p>}
              </div>
              <button type="button" className="btn" disabled={disabled} aria-label={"Remove day " + b.day + " event " + b.text}
                onClick={() => void save({ remove: b.id })}>Remove</button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
