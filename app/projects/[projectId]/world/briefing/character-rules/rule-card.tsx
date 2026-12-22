"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { checkContent, lenses, reviewState, type FirstDraft, type RuleVersion } from "@/lib/characters/rule-review";
import { saveRuleReview } from "./actions";

type Source = { row: RuleVersion; day: number; profileVersion: number };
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
        <RuleCard key={selected} name={name} row={row} day={row.day} profileVersion={row.profile_version}
          onClose={() => setSelected("")} />
      </>}
    </div>
  );
}

export function RuleCard({ name, row, day, profileVersion, onClose }: Props) {
  // A background refresh must not attach older edits to a newer revision.
  const fresh = row.revision === 0;
  const [edit, setEdit] = useState<(Source & { lines: string; knowledge: RuleVersion["knowledge"] }) | null>(
    fresh ? { row, day, profileVersion, lines: "", knowledge: row.knowledge } : null
  );
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const changedElsewhere = edit && (edit.row.project_id !== row.project_id || edit.row.character_id !== row.character_id || edit.row.revision !== row.revision ||
    edit.day !== day || edit.profileVersion !== profileVersion);
  const state = fresh ? "new" : reviewState(row, profileVersion, day);
  const content = edit ? {
    rules: edit.lines.split(/\r?\n/).map(s => s.trim()).filter(Boolean),
    knowledge: edit.knowledge,
  } : { rules: row.rules, knowledge: row.knowledge };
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
        This copy used profile v{row.profile_version} on Day {row.day}. Check the current profile and private knowledge,
        then save a fresh draft for Day {day} before approving.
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
          <div className="grid gap-3 text-sm">
            {lenses.map(([key, label, hint]) => edit ? (
              <label key={key} className="grid gap-1">
                <span>{label}</span>
                <span className="text-xs text-muted">{hint}</span>
                <textarea className="field text-sm" value={edit.knowledge[key]} maxLength={1000}
                  rows={3} readOnly={pending}
                  onChange={e => setEdit({ ...edit, knowledge: { ...edit.knowledge, [key]: e.target.value } })} />
              </label>
            ) : (
              <div key={key}>
                <h4 className="font-medium">{label}</h4>
                <p className="whitespace-pre-wrap text-soft">{row.knowledge[key].trim() || "Nothing established."}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
      <footer className="mt-6 flex flex-wrap items-center gap-3 border-t border-line pt-4 text-sm">
        {edit ? <>
          <button className="btn" disabled={pending} onClick={() => {onClose?.(); setEdit(null); setError("");}}>{fresh ? "Cancel draft" : "Cancel edits"}</button>
          <button className="btn" disabled={blocked} onClick={() => save(false)}>Save draft</button>
        </> : <button className="btn" disabled={pending}
          onClick={() => {setError(""); setEdit({ row, day, profileVersion, lines: row.rules.join("\n"), knowledge: row.knowledge });}}>
          {state === "draft" ? "Edit draft" : "Prepare revision"}
        </button>}
        {state === "draft" && <button className="btn-primary ml-auto" disabled={blocked} onClick={() => save(true)}>
          Approve {name}’s rules and knowledge
        </button>}
        {pending && <span role="status">Saving…</span>}
        {(changedElsewhere || showProblem || error) && <p className="w-full text-danger" role="alert">
          {changedElsewhere ? "The source changed in another tab. Copy any edits you need and cancel to see the new version." : problem || error}
        </p>}
      </footer>
    </article>
  );
}
