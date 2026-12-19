"use client";
import { useState, useTransition } from "react";
import { saveObservatory } from "@/app/projects/[projectId]/market-actions";
import { themes, topics, prompts, type Theme, type Watch } from "@/lib/ticker/observatory";

type Props = { project: string; version: number };
function useSave({ project, version }: Props) {
  const [busy, start] = useTransition();
  const [message, setMessage] = useState("");
  function save(change: Parameters<typeof saveObservatory>[2]) {
    setMessage("");
    start(async () => {
      try {
        const error = await saveObservatory(project, version, change);
        setMessage(error ?? "Saved.");
      } catch {
        setMessage("Couldn’t confirm the save. Reload to check.");
      }
    });
  }
  return { save, busy, message, markDirty: () => setMessage("Unsaved changes") };
}

export function ExerciseSettings({ project, version, enabled }: Props & { enabled: Theme[] }) {
  const { save, busy, message, markDirty } = useSave({ project, version });
  return (
    <details className="panel p-4 text-sm">
      <summary className="cursor-pointer">
        Observatory settings ·{" "}
        {enabled.length
          ? enabled.length + (enabled.length === 1 ? " exercise enabled" : " exercises enabled")
          : "Off"}
      </summary>
      <form
        onChange={markDirty}
        className="mt-3 space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          save({ themes: new FormData(e.currentTarget).getAll("exercise").map(String) });
        }}
      >
        <fieldset className="space-y-2" disabled={busy}>
          <legend className="text-muted mb-2">
            Enable at least one exercise to save market topics. Turning all exercises off hides the
            Observatory and keeps your saved topics.
          </legend>
          {themes.map((t) => (
            <label key={t} className="flex gap-2 items-center">
              <input type="checkbox" name="exercise" value={t} defaultChecked={enabled.includes(t)} />
              {prompts[t].title}
            </label>
          ))}
          <button className="btn">{busy ? "Saving…" : "Save exercises"}</button>
        </fieldset>
        <p role="status">{message}</p>
      </form>
    </details>
  );
}

export function TopicSetting({ project, version, row }: Props & { row: Watch }) {
  const { save, busy, message, markDirty } = useSave({ project, version });
  const initial = row.stale ? "" : (row.saved ?? "auto");
  return (
    <form
      onChange={markDirty}
      className="space-y-1"
      onSubmit={(e) => {
        e.preventDefault();
        const topic = String(new FormData(e.currentTarget).get("topic"));
        save({ series: row.id, question: row.question, deadline: row.deadline, topic });
      }}
    >
      {row.stale && (
        <p className="text-sm font-medium">Terms changed. Review before including this market again.</p>
      )}
      <select
        key={initial + row.question + row.deadline}
        className="field"
        required
        name="topic"
        aria-label={"Topic for " + row.question}
        defaultValue={initial}
        disabled={busy}
      >
        {row.stale && (
          <option value="" disabled>
            Review topic
          </option>
        )}
        <option value="auto">Auto · {topics[row.suggested]}</option>
        {Object.entries(topics).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
      <button className="btn" disabled={busy}>
        {busy ? "Saving…" : "Save topic"}
      </button>
      <p className="text-xs text-muted" role="status">
        {message ||
          (row.stale
            ? "Excluded pending review"
            : row.saved
              ? "Saved · " + topics[row.saved]
              : "Automatic suggestion")}
      </p>
    </form>
  );
}
