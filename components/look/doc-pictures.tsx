"use client";
// Pick pictures out of a Google Doc treatment for Look & Feel. The Doc is read in this
// browser with her own Google permission (the same way the Treatment reader opens it);
// only the pictures she chooses are uploaded to the film. No model.
import { useEffect, useRef, useState } from "react";
import { googleConfig, openDocWithPermission } from "@/lib/google/client";
import { splitDocExport } from "@/lib/google/links";

type Pic = { name: string; url: string; file: File };
const TYPE: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg" };

/** The Doc export's pictures as files Look & Feel can take (PNG and JPEG), and how many it can't. */
export function docPictureFiles(entries: { name: string; bytes: Uint8Array }[], title: string): { files: File[]; skipped: number } {
  const { images } = splitDocExport(entries);
  const base = title.replace(/[^\p{L}\p{N} _-]+/gu, "").trim().slice(0, 60) || "Treatment";
  const files = images.flatMap((e, i) => {
    const ext = e.name.split(".").pop()?.toLowerCase() ?? "";
    const type = TYPE[ext];
    return type && e.bytes.byteLength > 0 ? [new File([e.bytes as BlobPart], `${base} picture ${i + 1}.${ext === "jpeg" ? "jpg" : ext}`, { type })] : [];
  });
  return { files, skipped: images.length - files.length };
}

export function DocPictures({ fileId, title, busy, onPick }: { fileId: string; title: string; busy: boolean; onPick: (files: File[]) => void }) {
  const cfg = googleConfig();
  const [state, setState] = useState<{ kind: "idle" } | { kind: "loading" } | { kind: "error"; text: string } | { kind: "ready"; pics: Pic[]; skipped: number }>({ kind: "idle" });
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const urls = useRef<string[]>([]);
  useEffect(() => () => { urls.current.forEach((u) => URL.revokeObjectURL(u)); }, []);

  async function open() {
    if (!cfg) return;
    setState({ kind: "loading" });
    try {
      const { entries, name } = await openDocWithPermission(cfg, fileId);
      const { files, skipped } = docPictureFiles(entries, name || title);
      urls.current.forEach((u) => URL.revokeObjectURL(u));
      const pics = files.map((file) => ({ name: file.name, url: URL.createObjectURL(file), file }));
      urls.current = pics.map((p) => p.url);
      setChosen(new Set());
      setState({ kind: "ready", pics, skipped });
    } catch (e) {
      setState({ kind: "error", text: e instanceof Error ? e.message : "Couldn't open the treatment." });
    }
  }
  const toggle = (name: string) => setChosen((s) => { const n = new Set(s); if (n.has(name)) n.delete(name); else n.add(name); return n; });

  if (!cfg) return <p className="help">Google isn&apos;t set up on this server, so the treatment&apos;s pictures can&apos;t be read here. Download them and use Upload instead.</p>;
  if (state.kind !== "ready") {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-xs text-muted">Pictures inside your Google Doc treatment. STUDIO opens the Doc in this browser with your Google permission; only the pictures you choose are added to the film.</p>
        <button type="button" className="btn self-start" disabled={state.kind === "loading" || busy} onClick={open}>{state.kind === "loading" ? "Opening your treatment…" : `Show the pictures in “${title}”`}</button>
        {state.kind === "error" && <p role="alert" className="text-xs text-danger">{state.text}</p>}
      </div>
    );
  }
  const { pics, skipped } = state;
  return (
    <div className="flex flex-col gap-2">
      {pics.length === 0 ? <p className="help">This Doc has no PNG or JPEG pictures{skipped ? ` (${skipped} in other formats can’t be used)` : ""}.</p> : (
        <>
          <p className="text-xs text-muted">{pics.length} picture{pics.length === 1 ? "" : "s"} in “{title}”. Choose the ones that show how the film should look.{skipped ? ` ${skipped} in other formats can’t be used.` : ""}</p>
          <ul className="grid max-h-96 grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-5">
            {pics.map((p, i) => {
              const on = chosen.has(p.name);
              return (
                <li key={p.name}>
                  <button type="button" aria-pressed={on} disabled={busy} onClick={() => toggle(p.name)}
                    className={`relative flex w-full flex-col border text-left text-[11px] focus-visible:outline-2 focus-visible:outline-brand ${on ? "border-brand" : "border-line hover:border-line-strong"}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.url} alt={`Picture ${i + 1} from the treatment`} loading="lazy" className="aspect-[4/3] w-full bg-panel-2 object-cover" />
                    <span className="truncate p-1">{on ? "✓ " : ""}Picture {i + 1}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn-primary min-h-9" disabled={busy || chosen.size === 0} onClick={() => onPick(pics.filter((p) => chosen.has(p.name)).map((p) => p.file))}>
              {chosen.size ? `Add ${chosen.size} to Look & Feel` : "Choose pictures to add"}
            </button>
            <button type="button" className="btn min-h-9" disabled={busy} onClick={() => setChosen(chosen.size === pics.length ? new Set() : new Set(pics.map((p) => p.name)))}>{chosen.size === pics.length ? "Clear" : "Select all"}</button>
            <button type="button" className="btn-quiet min-h-9" disabled={busy} onClick={open}>Read the Doc again</button>
          </div>
        </>
      )}
    </div>
  );
}
