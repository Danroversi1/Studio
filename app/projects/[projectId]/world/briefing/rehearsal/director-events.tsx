"use client";

import { useState } from "react";
import { INTENSITY_LABEL } from "@/lib/sim/rules";
import { DAYS, type Seed } from "@/lib/rehearsal/types";
import { impact, validateBeats, type DirectorBeat } from "@/lib/rehearsal/director-beats";

export function DirectorEvents({ seed, events, onChange }: {
  seed: Seed;
  events: DirectorBeat[];
  onChange: (events: DirectorBeat[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [strength, setStrength] = useState<DirectorBeat["intensity"]>(2);
  const delta = impact(strength);
  function add(data: FormData) {
    const beat: DirectorBeat = {
      id: crypto.randomUUID(), origin: "director", basis: "fiction",
      text: String(data.get("event") ?? "").trim(),
      day: Number(data.get("day")), actors: data.getAll("actors").map(String), intensity: strength,
    };
    const next = [...events, beat].sort((a, b) => a.day - b.day);
    const problem = validateBeats(seed, next);
    setError(problem);
    if (problem) return;
    onChange(next);
    setOpen(false);
  }

  return (
    <section className="panel grid min-w-0 gap-3 p-5 sm:p-7" aria-labelledby="director-events">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="display text-3xl" id="director-events">Director events</h2>
        <button type="button" className="btn-primary" aria-expanded={open} onClick={() => { setError(""); setOpen(!open); }}>
          {open ? "Cancel" : "Add event"}
        </button>
      </div>
      <p className="help">Fiction for this rehearsal only. Each event replaces one day’s cue or recovery for the people you choose.
        Remove it to replay without it. Refreshing clears these events.</p>
      {open && (
        <form className="grid gap-4 text-sm" onSubmit={e => { e.preventDefault(); add(new FormData(e.currentTarget)); }}>
          <label className="grid gap-1">
            What happens?
            <textarea name="event" className="field" rows={2} maxLength={600} required
              placeholder="A plane disappears from the tower’s radar." />
          </label>
          <div className="flex flex-wrap gap-4">
            <label className="grid gap-1">Story day
              <input className="field w-28" type="number" name="day" required min={seed.day} max={seed.day + DAYS - 1}
                defaultValue={seed.day + (seed.actors.every(a => a.scored) ? 1 : 0)} />
            </label>
            <label className="grid gap-1">Impact
              <select className="field" value={strength} onChange={e => setStrength(Number(e.target.value) as DirectorBeat["intensity"])}>
                {([1,2,3] as const).map(level => <option value={level} key={level}>{INTENSITY_LABEL[level]}</option>)}
              </select>
            </label>
            <p className="self-end pb-2 text-soft">Stress +{delta.stress} · Happiness {delta.happiness}</p>
          </div>
          <fieldset className="min-w-0">
            <legend className="mb-2 font-medium">Who experiences it?</legend>
            <div className="flex flex-wrap gap-3">
              {seed.actors.map(a => (
                <label className="flex items-center gap-2" key={a.id}>
                  <input type="checkbox" name="actors" value={a.id} />{a.name}
                </label>
              ))}
            </div>
          </fieldset>
          <p className="help">You set the pressure. The rehearsal uses each character’s existing concerns and thresholds to decide their response.
            The wording describes the action for the writer.</p>
          {error && <p role="alert" className="text-danger">{error}</p>}
          <button className="btn-primary w-fit" type="submit">Rehearse event</button>
        </form>
      )}
      <ul aria-live="polite" className="divide-y divide-line">
        {events.map(b => (
          <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
            <div className="min-w-0 flex-1 basis-56 break-words">
              <p className="eyebrow">Day {b.day} · Director beat · {INTENSITY_LABEL[b.intensity]}</p>
              <p>{b.text}</p>
              <p className="help">{seed.actors.filter(a => b.actors.includes(a.id)).map(a => a.name).join(", ")}</p>
            </div>
            <button type="button" className="btn" aria-label={"Remove day " + b.day + " event " + b.text}
              onClick={() => onChange(events.filter(e => e.id !== b.id))}>Remove</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
