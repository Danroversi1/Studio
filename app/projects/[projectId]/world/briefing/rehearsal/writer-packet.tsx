"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import type { DailyResult } from "@/lib/rehearsal/daily";
import { findings, packetThrough, writerPacket, type Path, type Rehearsal, type References } from "@/lib/rehearsal/writer-packet";
import { loadWriterReferences } from "./writer-actions";
import { storyBranch, storyView } from "@/lib/rehearsal/story-view";
import { StoryStamp, StoryWarnings } from "./story-time";

export function WriterPacket({ projectId, path, rehearsal, beatVersion, saved }: {
  projectId: string;
  beatVersion: number;
  path?: Path;
  rehearsal: Rehearsal;
  saved?: Pick<DailyResult, "id" | "day" | "runDate">;
}) {
  const [direction, setDirection] = useState("");
  const [continuity, setContinuity] = useState("");
  const [loaded, setLoaded] = useState<{ path: Path; refs: References }>();
  const [failure, setFailure] = useState<{ path: Path; error: string }>();
  const [number, setNumber] = useState("");
  const [pending, start] = useTransition();
  const [copied, setCopied] = useState("");
  const preview = useRef<HTMLTextAreaElement>(null);
  const refs = loaded && loaded.path === path ? loaded.refs : undefined;
  const branch = storyBranch(saved?.id);
  const { seed, run } = rehearsal;
  const day = packetThrough(rehearsal);
  const story = useMemo(() => storyView(seed, run, day, branch), [seed, run, day, branch]);
  const source = saved
    ? "\nSaved rehearsal · " + saved.runDate + " UTC · Director events v" + beatVersion
    : "";
  const selected = path && refs ? findings({ ...rehearsal, branch }, path) : "";
  const text = selected && refs ? writerPacket(selected + source, refs, Number(number), direction, continuity) : "";

  function prepare(choice: Path) {
    setFailure(undefined);
    setLoaded(undefined);
    setCopied("");
    start(async () => {
      try {
        const result = await loadWriterReferences(projectId, saved?.day ?? rehearsal.seed.day, beatVersion, saved?.id);
        if ("error" in result) return setFailure({ path: choice, error: result.error });
        setNumber(String(result.refs.next));
        setLoaded({ path: choice, refs: result.refs });
      } catch {
        setFailure({ path: choice, error: "Couldn’t reach Studio. Try again." });
      }
    });
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
    } catch {
      preview.current?.focus();
      preview.current?.select();
      setCopied("manual");
    }
  }

  return (
    <section id="writer-packet" tabIndex={-1} aria-labelledby="writer-title" className="panel grid min-w-0 scroll-mt-20 gap-4 p-5 sm:p-7">
      <header className="grid gap-1">
        <h2 id="writer-title" className="display text-3xl">Writer’s packet</h2>
        <StoryStamp day={story.day} branch={story.branch} />
      </header>
      {path && <StoryWarnings warnings={story.warnings} />}
      <p className="help">{saved ? "Saved rehearsal." : "Private rehearsal."} Current Studio references can include later material. Only use facts each character knew by their scene. Preparing text makes no model calls, saved changes or approvals.</p>
      <p aria-live="polite" className="break-words">
        {path ? "Day " + path.day + " · " + path.question : "Choose a path under Story choices to prepare an episode."}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm">
          Director’s direction
          <textarea className="field" rows={3} value={direction} maxLength={4000}
            onChange={(e) => setDirection(e.target.value)} placeholder="Whose choice drives this episode? What should we see or hear?" />
        </label>
        <label className="grid gap-1 text-sm">
          Continuity notes
          <textarea className="field" rows={3} value={continuity} maxLength={4000}
            onChange={(e) => setContinuity(e.target.value)} placeholder="What did each person witness? What must stay unresolved?" />
        </label>
      </div>
      <button className="btn btn-primary w-fit" type="button" disabled={!path || pending} onClick={() => path && prepare(path)}>
        {pending ? "Reading Studio…" : refs ? "Refresh references" : "Prepare writer’s packet"}
      </button>
      {failure && failure.path === path && <p role="alert">{failure.error}</p>}
      {refs && (
        <>
          <p className="help">Check the private cast readings, latest drafts, confirmed decisions and opening three boards before sharing. Editing the notes updates the packet.</p>
          {!!refs.warnings.length && (
            <details className="text-sm text-ember">
              <summary className="cursor-pointer">Reference limits ({refs.warnings.length})</summary>
              <ul>{refs.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
            </details>
          )}
          <label className="flex items-center gap-2 text-sm">
            Episode number
            <input className="field w-24" type="number" min={1} max={999} step={1} value={number} onChange={(e) => setNumber(e.target.value)} />
          </label>
          {!text && <p role="alert">{selected ? "Enter a whole episode number from 1 to 999." : "This path has no eligible findings. Choose another day."}</p>}
          <textarea className="field min-w-0 font-mono text-xs" readOnly ref={preview} rows={12} value={text} aria-label="Packet preview" />
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="btn" disabled={!text} onClick={copy}>Copy packet</button>
            <span className="help" role="status">
              {copied === "manual" ? "Use your browser’s Copy command." : copied && copied === text ? "Copied." : ""}
            </span>
          </div>
          <p className="help">
            Review the returned draft. Add the Fountain block in the{" "}
            <a className="link-accent" target="_blank" rel="noopener noreferrer" href={"/projects/" + projectId + "/script?handoff=1"}>Script desk</a>
            {" "}and paste the JSON block in{" "}
            <a className="link-accent" target="_blank" rel="noopener noreferrer" href={"/projects/" + projectId + "/storyboards?paste=1"}>Storyboards</a>.
            {" "}Both open in a new tab.
          </p>
        </>
      )}
    </section>
  );
}
