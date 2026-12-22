"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { importShotList } from "@/app/projects/[projectId]/storyboard-actions";
import { previewShotList, SHOT_LIST_EXAMPLE } from "@/lib/storyboard/shot-list";

export function PasteShotList({ projectId, existing }: {
  projectId: string; existing: { id: string; title: string }[];
}) {
  const router = useRouter();
  const [raw, setRaw] = useState("");
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const list = previewShotList(raw);
  const preview = list.ok ? list : list.preview;
  const base = `/projects/${projectId}/storyboards`;
  const duplicate = list.ok && existing.find((s) => s.title.trim().toLowerCase() === list.title.toLowerCase());

  function save() {
    if (!list.ok || duplicate || busy) return;
    setError("");
    start(async () => {
      try {
        const result = await importShotList(projectId, raw);
        if (result.ok) router.push(`${base}/${result.id}`);
        else setError(result.error);
      } catch {
        setError("Studio lost the connection. Check your storyboards before trying again.");
      }
    });
  }

  return (
    <section className="panel flex min-w-0 flex-col gap-4 p-5" aria-labelledby="paste-heading">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="paste-heading" className="font-semibold">Paste shot list</h2>
        <span className="eyebrow">60 seconds · 9:16</span>
      </div>
      <p className="text-sm text-muted">
        Paste the JSON block from ChatGPT to preview a new storyboard. Every shot starts as a proposal.
        Existing boards stay unchanged. Save the Fountain script separately on the{" "}
        <Link className="link-accent" href={`/projects/${projectId}/script?handoff=1`}>Script desk</Link>.
      </p>
      <details className="text-sm">
        <summary className="cursor-pointer">See a two-shot example</summary>
        <pre className="my-2 whitespace-pre-wrap break-words border border-line p-3 text-xs">{SHOT_LIST_EXAMPLE}</pre>
      </details>
      <label className="flex min-w-0 flex-col gap-1 text-sm">
        <span className="font-medium">Shot list JSON</span>
        <textarea className="field min-w-0 font-mono text-xs" rows={8} placeholder={'{ "title": "Episode 04 — …", "shots": [ … ] }'}
          spellCheck={false} readOnly={busy} value={raw} onChange={(e) => { setRaw(e.target.value); setError(""); }} />
      </label>
      <div aria-live="polite" className="text-sm">
        {!list.ok && raw.trim() && <p className={preview ? "text-ember" : "text-danger"}>{list.error}</p>}
        {!list.ok && preview && <p className="font-semibold">{preview.title} · Preview only</p>}
        {list.ok && <p className="font-semibold">{list.title} · {list.shots.length} proposed {list.shots.length === 1 ? "shot" : "shots"} · 60 s</p>}
        {duplicate && <p className="mt-1 text-danger">
          That title is in use. <Link className="underline" href={`${base}/${duplicate.id}`}>Open the existing board</Link> or rename this cut in the JSON.
        </p>}
        {error && <p className="text-danger">{error}</p>}
      </div>
      {preview && (
        <ol className="max-h-96 overflow-y-auto border-y border-line" aria-label="Proposed shots">
          {preview.shots.map(({ content: c, notes }) => (
            <li key={c.shotNumber} className="grid gap-2 border-b border-line py-3 text-sm break-words last:border-0 sm:grid-cols-[7rem_minmax(0,1fr)]">
              <p className="font-mono text-xs">{c.shotNumber} · {c.durationS} s</p>
              <div className="flex flex-col gap-1 whitespace-pre-wrap">
                <p className="text-xs text-muted">{c.notice}</p>
                <p>{c.action}</p>
                {c.dialogue && <p className="italic">{c.dialogue}</p>}
                {(c.characters?.length || c.location) ? <p className="text-xs text-muted">{[c.location, c.characters?.join(", ")].filter(Boolean).join(" · ")}</p> : null}
                {c.sound && <p className="text-xs text-muted">Sound · {c.sound}</p>}
                {notes && <p className="text-xs text-muted">Notes · {notes}</p>}
              </div>
            </li>
          ))}
        </ol>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-primary" disabled={busy || !list.ok || !!duplicate} onClick={save}>
          {busy ? "Creating storyboard…" : "Create proposal storyboard"}
        </button>
        {!busy && <Link className="btn" href={base}>Cancel</Link>}
      </div>
    </section>
  );
}
