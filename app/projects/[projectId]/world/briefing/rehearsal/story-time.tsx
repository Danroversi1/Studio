import type { StoryView } from "@/lib/rehearsal/story-view";

type Item = StoryView["items"][number];

const labels = {
  documented: ["Documented source", "bg-panel-2 text-text border-line-strong"],
  approved: ["Approved fiction", "bg-ok-soft text-ok border-transparent"],
  emerged: ["Simulation", "bg-accent-soft text-accent border-transparent"],
  assumption: ["Assumption", "bg-warn-soft text-warn border-transparent"],
} as const;

export function SourceTag({ source }: Pick<Item, "source">) {
  const [label, style] = labels[source];
  return <span className={"badge border " + style}>{label}</span>;
}

export function StoryStamp({ day, branch }: Pick<StoryView, "day" | "branch">) {
  return <p className="eyebrow min-w-0 break-words tabular-nums">
    As of story day {day} · Branch {branch}
  </p>;
}

export function StoryWarnings({ warnings }: Pick<StoryView, "warnings">) {
  if (!warnings.length) return null;
  return (
    <div className="grid gap-1 border-l-2 border-warn bg-warn-soft px-3 py-2 text-sm text-warn" role="status">
      <p>{warnings[0]}</p>
      {warnings.length > 1 && <details>
        <summary className="cursor-pointer">More timeline notes ({warnings.length - 1})</summary>
        <ul>{warnings.slice(1).map((warning, i) => <li key={i}>{warning}</li>)}</ul>
      </details>}
    </div>
  );
}

function SourceReference({ value }: { value: string }) {
  if (/^https:\/\//i.test(value.trim())) {
    try {
      const url = new URL(value);
      if (url.protocol !== "https:" || url.username || url.password) return null;
      return <a href={url.href} target="_blank" rel="noopener noreferrer" className="text-xs text-accent underline underline-offset-2">
        Source · {url.hostname} ↗
      </a>;
    } catch { return null; }
  }
  return <span className="text-xs text-muted">{value}</span>;
}

// A timeline is a director's view. Never include other people's receipts in
// a character view, even if they happen to share that character's name.
export function StoryTrace({ view, actorId }: { view: StoryView; actorId?: string }) {
  const days = new Map<number, Item[]>();
  for (const item of view.items) {
    if (!Number.isSafeInteger(item.day) || item.day < 0 || item.day > view.day ||
        (actorId !== undefined && item.actorId !== actorId)) continue;
    const entries = days.get(item.day) ?? [];
    entries.push(item);
    days.set(item.day, entries);
  }
  if (!days.size) return <p className="help">No sources recorded for this view.</p>;
  return (
    <ol className="grid min-w-0 divide-y divide-line" aria-label="Sources by story day">
      {[...days].sort(([a], [b]) => a - b).map(([day, entries]) => (
        <li key={day} className="grid min-w-0 gap-2 py-4 sm:grid-cols-[5rem_1fr]">
          <span className="eyebrow tabular-nums">Day {day}</span>
          <ul className="grid min-w-0 gap-4 border-l border-line pl-4">
            {entries.map((entry, i) => (
              <li key={i} className="grid min-w-0 gap-1 break-words">
                <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
                  <SourceTag source={entry.source} />
                  <p className="text-sm font-medium">{entry.actor && entry.actor + " · "}{entry.label}</p>
                </div>
                {entry.detail && <p className="text-sm leading-relaxed text-soft">{entry.detail}</p>}
                {entry.ref && <SourceReference value={entry.ref} />}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}

// This surface belongs to the current project, never to a historical replay.
export function CanonStory({ view }: { view: StoryView | null }) {
  return (
    <section id="story-time" className="panel grid min-w-0 scroll-mt-20 gap-3 p-5 sm:p-7" aria-labelledby="story-time-title">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="story-time-title" className="display text-3xl">Story Time</h2>
        {view && <StoryStamp day={view.day} branch={view.branch} />}
      </header>
      {view ? <>
        <p className="help">The film’s timeline is separate from private rehearsal days. A story event can reach different characters at different times.</p>
        <StoryWarnings warnings={view.warnings} />
        {view.items.length ? <details open={view.items.length <= 4} className="min-w-0 border-t border-line pt-3">
          <summary className="cursor-pointer text-sm font-medium">Film timeline</summary>
          <StoryTrace view={view} />
        </details> : <p className="text-sm text-soft">No events are recorded through this story day.</p>}
      </> : <p className="help">The film timeline is unavailable. Private rehearsals remain separate.</p>}
    </section>
  );
}
