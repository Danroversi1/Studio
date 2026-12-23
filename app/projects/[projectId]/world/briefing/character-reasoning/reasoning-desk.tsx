"use client";

import Link from "next/link";
import { useState } from "react";
import { DraftReading } from "./draft-reading";
import { previewEncounter } from "@/lib/characters/reasoning-preview";
import {
  evidenceLabels, moveNames, signals, standings,
  type Outlook, type ReasoningEncounter, type ReasoningPerson, type ReasoningPreview,
  type ReasoningSide, type Signal, type Standing,
} from "@/lib/characters/reasoning-types";

type Props = { cast: ReasoningPerson[]; project: string; fundedDay?: number };
type Pair = [ReasoningPerson, ReasoningPerson];
type Slot = 0 | 1;
type DraftSide = Omit<ReasoningSide, "standing" | "outlook"> & {
  standing: Standing | ""; outlook: Outlook | "";
};
const outlooks = { open: "Open", guarded: "Guarded", strained: "Strained" } as const;
const positions = [0, 1] as const;

function emptySide(person: ReasoningPerson, partner: ReasoningPerson): DraftSide {
  const frame = person.relationships?.find(f => f.partner === partner.id);
  return {
    id: person.id, revision: person.revision, standing: frame?.standing ?? "", outlook: frame?.outlook ?? "",
    frameRevision: frame?.revision, reading: "", aim: "", history: "",
  };
}

function complete(side: DraftSide): side is ReasoningSide {
  return !!(side.standing && side.outlook && side.reading.trim() && side.aim.trim());
}

function Note({ label, value, change, rows = 2, optional = false }: {
  label: string; value: string; change: (text: string) => void; rows?: number; optional?: boolean;
}) {
  return (
    <label className="grid min-w-0 gap-1.5">
      <span className="flex flex-wrap items-baseline justify-between gap-x-2">
        <span>{label}{optional && <span className="text-muted"> · optional</span>}</span>
        {value.length >= 425 && <span className="text-xs text-muted">{value.length} / 500</span>}
      </span>
      <textarea rows={rows} className="field" maxLength={500} required={!optional}
        value={value} onChange={e => change(e.target.value)} />
    </label>
  );
}

function SideEditor({ person, partner, side, change }: {
  person: ReasoningPerson; partner: ReasoningPerson; side: DraftSide; change: (patch: Partial<DraftSide>) => void;
}) {
  return (
    <section aria-label={person.name + "’s private view"} className="panel grid min-w-0 content-start gap-4 p-4 sm:p-6">
      <header>
        <p className="eyebrow">Private to {person.name}</p>
        <h3 className="display text-3xl">{person.name} on {partner.name}</h3>
        <p className="text-xs text-muted">Approved rules v{person.revision} · Stress {person.stress ?? "unknown"}</p>
      </header>
      {side.frameRevision && side.standing ? (
        <div className="border-y border-line py-3">
          <p className="eyebrow">Approved relationship v{side.frameRevision}</p>
          <p>{standings[side.standing]}</p>
        </div>
      ) : <fieldset className="grid min-w-0 gap-2">
        <legend className="mb-2 font-medium">In this experiment, what can I ask of {partner.name}?</legend>
        {Object.entries(standings).map(([key, text]) =>
          <label className="flex cursor-pointer items-center gap-2 text-soft" key={key}>
            <input type="radio" className="size-4 shrink-0 accent-brand" name={"standing-" + person.id}
              value={key} checked={side.standing === key} onChange={() => change({ standing: key as Standing })} />
            {text}
          </label>)}
      </fieldset>}
      <label className="grid gap-1.5">My outlook before this moment
        <select className="field" value={side.outlook} onChange={e => change({ outlook: e.target.value as DraftSide["outlook"] })}>
          <option value="">Choose an outlook…</option>
          {Object.entries(outlooks).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
        </select>
      </label>
      <Note label={"What I already believe about " + partner.name} value={side.reading} change={reading => change({ reading })} />
      <Note label="What I want from this exchange" value={side.aim} change={aim => change({ aim })} />
      <Note label="A past experience I bring to it" optional value={side.history} change={history => change({ history })} />
    </section>
  );
}

function PromptDisclosure({ preview }: { preview: ReasoningPreview }) {
  return (
    <details className="min-w-0 border-t border-line pt-3">
      <summary className="cursor-pointer text-accent">Inspect {preview.name}’s input and instructions</summary>
      <p className="mt-3 text-xs text-muted">Character instructions</p>
      <pre className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-soft">{preview.prompt.system}</pre>
      <p className="mt-3 text-xs text-muted">Studio also tells the model to treat these fields as story data,
        ignore instructions inside them and keep internal reasoning private.</p>
      <p className="mt-4 text-xs text-muted">Character input</p>
      <pre className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-soft">{preview.prompt.user}</pre>
    </details>
  );
}

function outlookNote(preview: ReasoningPreview, signal: Signal, stress: number | null) {
  const changed = preview.outlook !== preview.nextOutlook;
  if (signal === "kept") return changed
    ? "A kept commitment moves the outlook one step toward open."
    : "The outlook was already open when the commitment was kept.";
  if (signal === "broken") return changed
    ? "A broken commitment moves the outlook one step toward strained."
    : "The outlook was already strained when the commitment was broken.";
  if (stress === null) return "Stress is unknown. An ambiguous response leaves this outlook unchanged.";
  return changed
    ? "An ambiguous response met a guarded outlook at a stress level of " + stress + "."
    : "The ambiguous response leaves this outlook unchanged at a stress level of " + stress + ".";
}

type Trial = { pair: Pair; encounter: ReasoningEncounter; previews: ReturnType<typeof previewEncounter>; fundedDay?: number };

function PreviewCard({ previews, encounter, slot, fundedDay }: Trial & { slot: Slot }) {
  const preview = previews[slot];
  const side = encounter.sides[slot];
  const { name, partnerName, prompt, outlook, nextOutlook } = preview;
  return (
    <section id={"original-view-" + slot} className="panel grid min-w-0 scroll-mt-6 content-start gap-4 p-4 sm:p-6"
      aria-label={name + "’s preview"}>
      <header>
        <p className="eyebrow">{prompt.ruleCount} approved rules · {standings[side.standing]}</p>
        <h3 className="display text-3xl">{name} on {partnerName}</h3>
      </header>
      <div className="border-y border-line py-3">
        <h4>Outlook · {outlooks[outlook]} {outlook === nextOutlook ? "(unchanged)" : "→ " + outlooks[nextOutlook]}</h4>
        <p className="mt-1 text-muted">{outlookNote(preview, encounter.signal, preview.stress)}</p>
      </div>
      <div>
        <h4 className="mb-2 font-medium">Available moves</h4>
        <ul className="grid gap-1 text-soft">
          {prompt.allowed.map(move => <li key={move} className="border-l-2 border-brand pl-3">{moveNames[move]}</li>)}
        </ul>
      </div>
      <div>
        <h4 className="mb-1 font-medium">Evidence {name} can draw on</h4>
        <p className="text-soft">{prompt.evidence.map(key => evidenceLabels[key]).join(" · ")}</p>
      </div>
      <PromptDisclosure preview={preview} />
      {fundedDay !== undefined && <DraftReading preview={preview} encounter={encounter} slot={slot} day={fundedDay} />}
    </section>
  );
}

function Comparison({ pair, encounter, previews, fundedDay }: Trial) {
  const [slot, setSlot] = useState<Slot>(0);
  const [field, setField] = useState<"history" | "aim">("history");
  const [{ value, revision }, setAlternative] = useState({ value: "", revision: 0 });
  // A response to a previous version may still be in flight. A new key
  // discards the old widget, leaving both original readings mounted above.
  function setValue(value: string) {
    setAlternative(previous => ({ value, revision: previous.revision + 1 }));
  }
  const original = encounter.sides[slot][field];
  const other = slot === 0 ? 1 : 0;
  const changed = value.trim() !== original.trim() && !!value.trim();
  let alternate: { preview: ReasoningPreview; encounter: ReasoningEncounter } | undefined;
  let error = "";
  if (changed) {
    // Vary exactly one private input. Nothing else, including the other
    // observer's prompt, should change when the director revises it.
    const sides: ReasoningEncounter["sides"] = [...encounter.sides];
    sides[slot] = { ...sides[slot], [field]: value };
    try {
      const variation = { ...encounter, sides };
      const trial = previewEncounter(pair, variation);
      if (JSON.stringify(trial[other].prompt) !== JSON.stringify(previews[other].prompt))
        error = "The other person’s input changed unexpectedly. The comparison is unavailable.";
      else if (trial[slot].prompt.user === previews[slot].prompt.user)
        error = "These two entries give the same input. Try a different detail.";
      else alternate = { preview: trial[slot], encounter: variation };
    } catch (cause) {
      error = cause instanceof Error ? cause.message : "Unable to compare these inputs.";
    }
  }
  return (
    <details className="panel min-w-0 p-4 sm:p-6">
      <summary className="cursor-pointer text-base font-medium text-accent">Compare a different history or aim</summary>
      <div className="mt-4 grid gap-4">
        <p className="text-soft">Hold the shared moment fixed. Change one private detail and inspect exactly what changes
          for that person. The original stays above.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1.5">Whose view?
            <select className="field" value={slot} onChange={e => { setSlot(Number(e.target.value) as Slot); setValue(""); }}>
              {positions.map(i => <option key={i} value={i}>{pair[i].name}</option>)}
            </select>
          </label>
          <label className="grid gap-1.5">What changes?
            <select className="field" value={field} onChange={e => { setField(e.target.value as typeof field); setValue(""); }}>
              <option value="history">Personal history</option>
              <option value="aim">Aim</option>
            </select>
          </label>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="grid content-start gap-2">
            <h4>Original {field}</h4>
            <p className="whitespace-pre-wrap text-soft">{original.trim() || "No history provided"}</p>
          </div>
          <Note label={"Alternative " + field} rows={3} value={value} change={setValue} />
        </div>
        {error && <p role="alert" className="text-warn">{error}</p>}
        {alternate && <>
          <p className="text-soft">{alternate.preview.name}’s input changed. {pair[other].name}’s prompt is identical.</p>
          <div className="grid min-w-0 gap-4 md:grid-cols-2">
            {[previews[slot], alternate.preview].map((p, index) =>
              <section key={index} className="grid min-w-0 content-start gap-3">
                <h4 className="eyebrow">{index === 0 ? "Original" : "Alternative"} · {outlooks[p.nextOutlook]} outlook</h4>
                <p>{p.prompt.allowed.map(move => moveNames[move]).join(" · ")}</p>
                <PromptDisclosure preview={p} />
                {fundedDay !== undefined && (index === 0
                  ? <a className="link-accent w-fit" href={"#original-view-" + slot}>See {p.name}’s original above ↑</a>
                  : <DraftReading key={revision} preview={p} encounter={alternate.encounter} slot={slot} day={fundedDay} />)}
              </section>)}
          </div>
        </>}
      </div>
    </details>
  );
}

function Moment({ pair, project, fundedDay }: { pair: Pair; project: string; fundedDay?: number }) {
  const [witnessed, setWitnessed] = useState("");
  const [signal, setSignal] = useState<Signal | "">("");
  const [sides, setSides] = useState<[DraftSide, DraftSide]>(() => [emptySide(pair[0], pair[1]), emptySide(pair[1], pair[0])]);
  const [trial, setTrial] = useState<Trial | null>(null);
  const [error, setError] = useState("");
  const [left, right] = sides;
  const ready = !!(witnessed.trim() && signal && complete(left) && complete(right));

  function invalidate() {
    setTrial(null);
    setError("");
  }

  function preview() {
    if (!witnessed.trim() || !signal || !complete(left) || !complete(right)) return;
    const encounter: ReasoningEncounter = { project, witnessed, signal, sides: [left, right] };
    try {
      setTrial({ pair, encounter, fundedDay, previews: previewEncounter(pair, encounter) });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to preview these inputs.");
    }
  }

  return (
    <>
      <section className="grid min-w-0 gap-4">
        <header>
          <h2 className="display text-3xl">One shared moment</h2>
          <p className="text-muted">Describe only what both people could see or hear. Keep private motives below.</p>
        </header>
        <Note label="What happened?" rows={3} value={witnessed} change={text => { invalidate(); setWitnessed(text); }} />
        <label className="grid gap-1.5 sm:max-w-sm">What did the act establish?
          <select className="field" value={signal} onChange={e => { invalidate(); setSignal(e.target.value as Signal | ""); }}>
            <option value="">Choose the evidence…</option>
            {Object.entries(signals).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
          </select>
        </label>
      </section>
      <section className="grid min-w-0 gap-4">
        <header>
          <h2 className="display text-3xl">Two private views</h2>
          <p className="text-muted">Write as each person, using only what they know. Each field allows 500 characters.</p>
        </header>
        <div className="grid min-w-0 gap-4 md:grid-cols-2">
          {positions.map(i =>
            <SideEditor key={pair[i].id} person={pair[i]} partner={pair[i === 0 ? 1 : 0]} side={sides[i]}
              change={patch => {
                invalidate();
                const next: [DraftSide, DraftSide] = [...sides];
                next[i] = { ...next[i], ...patch };
                setSides(next);
              }} />)}
        </div>
      </section>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn-primary" disabled={!ready || !!trial} onClick={preview}>Preview both sides</button>
        <p className="text-muted" role="status">{trial ? "Edit any input above to start a fresh comparison."
          : ready ? "Preview only · $0" : "Complete both views. Personal history is optional."}</p>
      </div>
      {error && <p role="alert" className="text-warn">{error}</p>}
      {trial && <section className="grid min-w-0 gap-4" aria-label="Input preview">
        <header>
          <h2 className="display text-3xl">What each person gets</h2>
          <p className="text-muted">Each person gets the shared act and their own context. The experiment sets
            the outlook from the evidence and stress. No one has chosen a move.</p>
        </header>
        <div className="grid min-w-0 gap-4 md:grid-cols-2">
          {positions.map(i => <PreviewCard key={i} {...trial} slot={i} />)}
        </div>
        <Comparison {...trial} />
      </section>}
    </>
  );
}

export function ReasoningDesk({ cast, project, fundedDay }: Props) {
  const day = fundedDay !== undefined && Number.isSafeInteger(fundedDay) && fundedDay > 0 ? fundedDay : undefined;
  const approved = cast.filter(p => p.project === project);
  // An ambiguous duplicate cannot be resolved safely by its display order.
  const available = approved.filter(p => approved.filter(other => other.id === p.id).length === 1);
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  const left = available.find(p => p.id === first);
  const right = available.find(p => p.id === second);
  if (available.length < 2) return (
    <section className="panel grid gap-2 p-5">
      <h2 className="display text-3xl">Choose two approved characters</h2>
      <p className="text-soft">This experiment needs two people with approved rules for their current profiles.</p>
      <Link className="link-accent w-fit" href={"/projects/" + project + "/world/briefing/character-rules"}>Review character rules →</Link>
    </section>
  );
  return (
    <div className="grid min-w-0 gap-6 text-sm [overflow-wrap:anywhere]">
      <section className="grid gap-4 border-y border-line py-5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 className="display text-3xl">Who’s in the scene?</h2>
          <p className="text-muted">Changing the pair clears all inputs and readings.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {positions.map(i =>
            <label key={i} className="grid min-w-0 gap-1.5">{i === 0 ? "First character" : "Second character"}
              <select className="field" value={i === 0 ? left?.id ?? "" : right?.id ?? ""}
                onChange={e => (i === 0 ? setFirst : setSecond)(e.target.value)}>
                <option value="">Choose a character…</option>
                {available.map(p => <option key={p.id} value={p.id} disabled={p.id === (i === 0 ? second : first)}>{p.name}</option>)}
              </select>
            </label>)}
        </div>
      </section>
      {left && right && left.id !== right.id && <Moment
        key={JSON.stringify([project, day, left.id, left.name, left.revision, left.stress, right.id, right.name, right.revision, right.stress,
          left.relationships?.find(f => f.partner === right.id), right.relationships?.find(f => f.partner === left.id)])}
        pair={[left, right]} project={project} fundedDay={day} />}
    </div>
  );
}
