import { readingLabel } from "@/lib/rehearsal/reading-status";
import type { Morning } from "@/lib/rehearsal/morning";
import { SourceTag, StoryStamp, StoryWarnings } from "./story-time";

type Props = {
  brief: Morning;
  day: number;
  date: string;
  branch?: string;
  warnings?: string[];
  watch?: string;
  onChoose?: () => void;
  note?: string;
};

export function MorningBrief({ brief, day, date, watch, onChoose, note, branch, warnings = [] }: Props) {
  const { previousDate, events, changes, question } = brief;
  const consecutive = previousDate && Date.parse(date) - Date.parse(previousDate) === 86_400_000;
  const title = brief.opening ? "Opening rehearsal" : consecutive ? "What changed overnight" : "Since the last run";
  const event = (e: Morning["events"][number], i: number) => (
    <div key={i} className="min-w-0 border-l-2 border-ember pl-3">
      <p className="font-medium">{e.text}</p>
      {e.participants.map((p, j) => <p key={j} className="mt-1 text-sm text-soft">{p.name} · {p.reading}</p>)}
    </div>
  );
  const change = (c: Morning["changes"][number], i: number) => (
    <div key={i} className="min-w-0">
      <h4 className="font-medium">{c.name}</h4>
      <p className="text-sm leading-relaxed text-soft">{c.lines.join(" ")}</p>
    </div>
  );
  return (
    <section aria-labelledby="morning-title" className="panel grid min-w-0 gap-5 break-words p-5 sm:p-7">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <div>
          <h2 id="morning-title" className="display text-3xl sm:text-4xl">{title}</h2>
          <StoryStamp day={day} branch={branch ?? "Unrecorded"} />
        </div>
        <p className="text-sm text-muted">Private rehearsal · <time dateTime={date}>{date}</time> UTC</p>
      </header>
      <StoryWarnings warnings={warnings} />
      <p className="text-sm text-soft">Character readings · {readingLabel(brief.characterReadings)}</p>
      {note && <p className="text-sm text-warn">{note}</p>}
      <div className="grid min-w-0 gap-5 border-t border-line pt-4 sm:grid-cols-[3fr_2fr] sm:gap-8">
        <div className="grid min-w-0 content-start gap-3">
          <h3 className="eyebrow flex flex-wrap items-center gap-2">What the cast learned or changed <SourceTag source="emerged" /></h3>
          {changes.length ? changes.slice(0, 3).map(change) :
            <p className="text-sm text-soft">No new lessons or changes of approach were recorded.</p>}
          {changes.length > 3 && <details className="grid gap-3">
            <summary className="cursor-pointer text-sm text-accent">More from the cast ({changes.length - 3})</summary>
            {changes.slice(3).map(change)}
          </details>}
        </div>
        <div className="grid min-w-0 content-start gap-3">
          <h3 className="eyebrow flex flex-wrap items-center gap-2">Director events · Fiction <SourceTag source="assumption" /></h3>
          {events.length ? events.slice(0, 2).map(event) :
            <p className="text-sm text-soft">No director event reached the cast on this day.</p>}
          {events.length > 2 && <details className="grid gap-3">
            <summary className="cursor-pointer text-sm text-accent">More events ({events.length - 2})</summary>
            {events.slice(2).map(event)}
          </details>}
        </div>
      </div>
      <div className="grid min-w-0 items-center gap-4 bg-accent-soft p-4 sm:grid-cols-[1fr_auto] sm:gap-6">
        <div className="min-w-0">
          <h3 className="eyebrow">Scene question</h3>
          <p className="display mt-1 text-2xl leading-tight sm:text-[1.75rem]">{question}</p>
        </div>
        {watch ? <a href={watch} className="btn-primary w-fit">Watch day {day} →</a> :
          onChoose ? <a href="#story-choices" onClick={onChoose} className="btn-primary w-fit">Choose this scene ↓</a>
            : <a href="#story-choices" className="link-accent">Story choices ↓</a>}
      </div>
    </section>
  );
}
