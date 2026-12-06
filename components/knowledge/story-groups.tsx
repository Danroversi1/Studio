"use client";
// World news read as stories: reports about the same thing sit together, with who reported
// it and when, and an honest note on how sure the reporting sounds. Grouping is done by
// code (lib/knowledge/stories.ts; no model). She can put stories together or split a
// report off; only those corrections are saved.
import { useMemo, useState } from "react";
import { kbItemsStory } from "@/app/projects/[projectId]/knowledge-actions";
import { ActionStatus as Status, useAction as useRun } from "@/components/use-action";
import { groupStories, STANDING_HINT, STANDING_LABEL, type Standing, type StoryInput, type StoryReport } from "@/lib/knowledge/stories";

const TONE: Record<Standing, string> = {
  disputed: "border-danger text-danger",
  confirmed: "border-ok bg-ok-soft text-ok",
  rumor: "border-warn bg-warn-soft text-warn",
  reported: "border-line text-text",
  single: "border-line text-muted",
};
const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

function ReportRow({ r, canSplit, pending, onSplit }: { r: StoryReport; canSplit: boolean; pending: boolean; onSplit: () => void }) {
  return (
    <li className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm">
      <span className="font-medium">{r.reaction ? "Discussion" : r.outlet ?? "Unknown outlet"}</span>
      <span className="text-xs text-muted">{r.dated ? day(r.at) : "date unknown"}</span>
      {r.url
        ? <a href={r.url} target="_blank" rel="noopener noreferrer nofollow" className="min-w-0 flex-1 basis-64 text-text/80 hover:text-accent hover:underline">{r.headline} <span aria-hidden className="text-accent">↗</span></a>
        : <span className="min-w-0 flex-1 basis-64 text-text/80">{r.headline}</span>}
      {canSplit && <button type="button" className="text-[11px] text-accent underline" disabled={pending} onClick={onSplit}>Not this story</button>}
    </li>
  );
}

export function StoryGroups({ projectId, canEdit, items }: { projectId: string; canEdit: boolean; items: StoryInput[] }) {
  const s = useRun();
  const stories = useMemo(() => groupStories(items), [items]);
  const [open, setOpen] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [limit, setLimit] = useState(30);
  const [multi, setMulti] = useState(false);
  const shown = (multi ? stories.filter((x) => x.outlets.length >= 2) : stories);
  const idsOf = (key: string) => { const st = stories.find((x) => x.key === key); return st ? [...st.reports, ...st.reactions].map((r) => r.id) : []; };
  const several = stories.filter((x) => x.outlets.length >= 2).length;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
        <span>{stories.length} {stories.length === 1 ? "story" : "stories"} · {several} reported by more than one outlet</span>
        <label className="flex items-center gap-1.5"><input type="checkbox" checked={multi} onChange={(e) => setMulti(e.target.checked)} /> Only those</label>
        {canEdit && picked.length >= 2 && (
          <button type="button" className="btn min-h-8 text-xs" disabled={s.pending}
            onClick={() => s.run(() => kbItemsStory({ projectId, itemIds: picked.flatMap(idsOf), mode: "merge" }), undefined, () => setPicked([]))}>
            These {picked.length} are the same story</button>
        )}
        {canEdit && picked.length === 1 && <span>Tick another story to put them together.</span>}
      </div>
      {shown.length ? (
        <ul className="flex flex-col divide-y divide-line">
          {shown.slice(0, limit).map((st) => {
            const isOpen = open === st.key;
            const all = [...st.reports, ...st.reactions];
            return (
              <li key={st.key} className="flex flex-col gap-1.5 py-3">
                <div className="flex items-start gap-2">
                  {canEdit && <input type="checkbox" className="mt-1.5" aria-label={`Choose "${st.headline}" to put together with another story`}
                    checked={picked.includes(st.key)} onChange={(e) => setPicked(e.target.checked ? [...picked, st.key] : picked.filter((k) => k !== st.key))} />}
                  <button type="button" aria-expanded={isOpen} className="min-w-0 flex-1 text-left text-[15px] font-semibold leading-snug hover:text-accent" onClick={() => setOpen(isOpen ? null : st.key)}>{st.headline}</button>
                </div>
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                  <span className={`border px-1.5 py-0.5 text-[10px] font-semibold ${TONE[st.standing]}`} title={STANDING_HINT[st.standing]}>{STANDING_LABEL[st.standing]}</span>
                  <span className="text-text">{st.outlets.length ? st.outlets.slice(0, 4).join(" · ") : "No outlet named"}{st.outlets.length > 4 ? ` · +${st.outlets.length - 4} more` : ""}</span>
                  <span>· first reported {day(st.first)}</span>
                  {st.reactions.length > 0 && <span>· {st.reactions.length} discussion{st.reactions.length === 1 ? "" : "s"}</span>}
                  {st.corrected && <span>· grouped by you</span>}
                  <button type="button" className="text-accent underline" onClick={() => setOpen(isOpen ? null : st.key)}>{isOpen ? "Close" : `Who reported it (${st.reports.length})`}</button>
                </p>
                {isOpen && (
                  <div className="ml-1 flex flex-col gap-2 border-l-2 border-line pl-3">
                    <p className="text-[11px] text-muted">{STANDING_HINT[st.standing]}</p>
                    <ul className="flex flex-col gap-1.5">
                      {all.map((r) => <ReportRow key={r.id} r={r} canSplit={canEdit && all.length > 1} pending={s.pending}
                        onSplit={() => s.run(() => kbItemsStory({ projectId, itemIds: [r.id], mode: "split" }))} />)}
                    </ul>
                    {canEdit && st.corrected && (
                      <button type="button" className="self-start text-[11px] text-accent underline" disabled={s.pending}
                        onClick={() => s.run(() => kbItemsStory({ projectId, itemIds: all.map((r) => r.id), mode: "auto" }))}>Let Studio group these again</button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      ) : <p className="text-sm text-muted">No story here has been reported by more than one outlet yet.</p>}
      {shown.length > limit && <button type="button" className="btn min-h-9 self-start text-xs" onClick={() => setLimit(limit + 30)}>Show more ({shown.length - limit} more)</button>}
      <Status msg={s.msg} />
    </div>
  );
}
