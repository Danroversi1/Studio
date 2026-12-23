"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import {
  checkContent, chooseMove, knowledgeText, lenses, moveLabels, reviewState,
  type FirstDraft, type Moves, type OpenConcern, type RuleVersion,
} from "@/lib/characters/rule-review";
import { saveRuleReview } from "./actions";

type Source = { row: RuleVersion; day: number; profileVersion: number; concerns: OpenConcern[] };
type Props = Source & { name: string; onClose?: () => void };

export function StartReview({ options }: { options: FirstDraft[] }) {
  const [selected, setSelected] = useState("");
  const choice = options.find(d => d.row.character_id === selected);
  if (!choice) return (
    <label className="flex flex-wrap items-center gap-3 text-sm">
      Start a draft
      <select className="field max-w-full" value="" onChange={e => setSelected(e.target.value)}>
        <option value="">Choose a character…</option>
        {options.map(({ name, row }) => <option key={row.character_id} value={row.character_id}>{name}</option>)}
      </select>
    </label>
  );
  const { row, name, cues, issue } = choice;
  return (
    <div className="grid gap-3">
      {issue ? <div className="panel grid gap-2 p-4 text-sm">
        <p role="alert">{issue}</p>
        <Link className="link-accent" href={`/projects/${row.project_id}/items/${selected}`}>Correct {name}’s profile</Link>
        <button className="btn w-fit" onClick={() => setSelected("")}>Back to selection</button>
      </div> : <>
        {!!cues.length && <details className="panel p-4 text-sm" open>
          <summary className="cursor-pointer">From {name}’s profile · cues only</summary>
          <ul className="mt-3 grid gap-2 text-soft">
            {cues.map(cue => <li key={cue.label}><strong>{cue.label}</strong> · {cue.text}</li>)}
          </ul>
        </details>}
        <RuleCard key={selected} name={name} row={row} day={row.day} profileVersion={row.profile_version} concerns={choice.concerns}
          onClose={() => setSelected("")} />
      </>}
    </div>
  );
}

export function RuleCard({ name, row, day, profileVersion, concerns, onClose }: Props) {
  // A background refresh must not attach older edits to a newer revision.
  const fresh = row.revision === 0;
  const [edit, setEdit] = useState<(Source & { lines: string; knowledge: RuleVersion["knowledge"]; moves: Moves }) | null>(
    fresh ? { row, day, profileVersion, concerns, lines: "", knowledge: row.knowledge, moves: {} } : null
  );
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const changedElsewhere = edit && (edit.row.project_id !== row.project_id || edit.row.character_id !== row.character_id || edit.row.revision !== row.revision ||
    edit.day !== day || edit.profileVersion !== profileVersion ||
    edit.concerns.length !== concerns.length || edit.concerns.some(c => !concerns.some(other => other.id === c.id)));
  const state = fresh ? "new" : reviewState(row, profileVersion, day, concerns);
  const content = edit ? {
    rules: edit.lines.split(/\r?\n/).map(s => s.trim()).filter(Boolean),
    knowledge: edit.knowledge, moves: edit.moves,
  } : { rules: row.rules, knowledge: row.knowledge, moves: row.moves };
  const problem = checkContent(content);
  const showProblem = problem && (!fresh || content.rules.length >= 5);
  const item = "/projects/" + row.project_id + "/items/" + row.character_id;
  const blocked = pending || !!problem || !!changedElsewhere;

  function save(approve: boolean) {
    if (blocked || (approve && state !== "draft")) return;
    setError("");
    start(async () => {
      const result = await saveRuleReview({
        ...content, approve, day, profileVersion, revision: row.revision,
        project: row.project_id, character: row.character_id,
      }).catch(() => ({ error: "Save could not be confirmed. Reload to check the latest revision." }));
      if (result.error) setError(result.error);
      else if (onClose) onClose();
      else setEdit(null);
    });
  }

  return (
    <article className="panel scroll-mt-6 p-5 sm:p-7" id={"character-" + row.character_id} aria-label={name}>
      <header className="mb-5 flex flex-wrap items-baseline gap-3">
        <h2 className="display text-4xl">{name}</h2>
        <span className={state === "approved" ? "text-xs text-ok" : "text-xs text-warn"} aria-live="polite">
          {fresh ? "New · unsaved" : (state === "approved" ? "Approved" : state === "outdated" ? "Review again" : "Draft") + " · v" + row.revision}
        </span>
        <Link href={item} target="_blank" className="link-accent ml-auto text-xs">Open profile v{profileVersion} ↗</Link>
      </header>
      {state === "outdated" && <p className="mb-4 text-sm text-warn">
        The profile, story day or active concerns have changed. A fresh draft starts with Auto.
        Review the current concerns and save a draft for Day {day} before approving.
      </p>}
      <div className="grid gap-7 md:grid-cols-2">
        <section>
          <h3 className="eyebrow mb-4">Behavior</h3>
          {edit ? <label className="grid gap-2 text-sm">
            <span>Write 5–7 rules, one per line · {content.rules.length} entered</span>
            <textarea className="field min-h-72 w-full text-sm" rows={16} value={edit.lines} readOnly={pending}
              onChange={e => setEdit({ ...edit, lines: e.target.value })} />
          </label> :
            <ol className="grid gap-4 text-sm leading-relaxed">
              {row.rules.map((rule,index) => <li key={index} className="flex gap-3">
                <span className="font-mono text-xs text-muted pt-1">{String(index+1).padStart(2,"0")}</span>
                <span>{rule}</span>
              </li>)}
            </ol>}
        </section>
        <section>
          <h3 className="eyebrow mb-4">Private knowledge · Day {edit ? day : row.day}</h3>
          {edit && <p className="mb-3 text-xs text-muted">Leave a field blank if it’s unknown.</p>}
          <div className="grid gap-3 text-sm">
            {lenses.map(([key, label, hint]) => edit ? (
              <label key={key} className="grid gap-1">
                <span>{label}</span>
                <span className="text-xs text-muted">{hint}</span>
                <textarea className="field text-sm" value={edit.knowledge[key]} maxLength={1000} placeholder="Unknown"
                  rows={3} readOnly={pending}
                  onChange={e => setEdit({ ...edit, knowledge: { ...edit.knowledge, [key]: e.target.value } })} />
              </label>
            ) : (
              <div key={key}>
                <h4 className="font-medium">{label}</h4>
                <p className="whitespace-pre-wrap text-soft">{knowledgeText(row.knowledge[key])}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
      <section className="mt-6 grid gap-3 border-t border-line pt-4 text-sm">
        <h3 className="eyebrow">Opening moves · Day {day}</h3>
        {!concerns.length ? <p className="text-muted">No active concerns.</p> : <>
          <p className="text-muted">Auto looks for English phrases in the goal and its condition. Rewording either can change
            the move. To ask what would change someone’s mind, seek a shared commitment or press for a decision,
            the character needs exactly one other participant named in the goal or condition.</p>
          {concerns.map(c => {
            const move = content.moves[c.id];
            return (
              <div key={c.id} className="grid items-center gap-2 md:grid-cols-2 md:gap-7">
                <div>
                  <p className="font-medium">{c.title}</p>
                  {c.condition && <p className="text-xs text-muted">{c.condition}</p>}
                </div>
                {edit ? <select className="field w-full min-w-0" aria-label={name + " · " + c.title}
                  disabled={pending || !!changedElsewhere} value={move ?? "auto"}
                  onChange={e => setEdit({ ...edit, moves: chooseMove(edit.moves, c.id, e.target.value as Moves[string] | "auto") })}>
                  <option value="auto">Auto</option>
                  {Object.entries(moveLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select> : <p className="text-soft">{state === "outdated" ? "Review again" : move ? moveLabels[move] : "Auto"}</p>}
              </div>
            );
          })}
        </>}
      </section>
      <footer className="mt-6 flex flex-wrap items-center gap-3 border-t border-line pt-4 text-sm">
        {state === "draft" && <p className="w-full text-soft">
          The text stays private. These opening moves apply on Day {day} unless a relationship sets the approach.
          When the story day or profile changes, these moves expire. Unassigned concerns return to Auto.
        </p>}
        {edit ? <>
          <button className="btn" disabled={pending} onClick={() => {onClose?.(); setEdit(null); setError("");}}>{fresh ? "Cancel draft" : "Cancel edits"}</button>
          <button className="btn" disabled={blocked} onClick={() => save(false)}>Save draft</button>
        </> : <button className="btn" disabled={pending}
          onClick={() => {setError(""); setEdit({ row, day, profileVersion, concerns, lines: row.rules.join("\n"),
            knowledge: row.knowledge, moves: state === "outdated" ? {} : row.moves });}}>
          {state === "draft" ? "Edit draft" : "Prepare revision"}
        </button>}
        {state === "draft" && <button className="btn-primary ml-auto" disabled={blocked} onClick={() => save(true)}>
          Approve {name}’s rules, knowledge and moves
        </button>}
        {pending && <span role="status">Saving…</span>}
        {(changedElsewhere || showProblem || error) && <p className="w-full text-danger" role="alert">
          {changedElsewhere ? "The source changed in another tab. Copy any edits you need and cancel to see the new version." : problem || error}
        </p>}
      </footer>
    </article>
  );
}
