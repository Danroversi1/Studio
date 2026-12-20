"use client";

import { useMemo } from "react";
import { rehearsalRetests } from "@/lib/rehearsal/retest-schedule";
import type { RetestCase } from "@/lib/rehearsal/retests";
import { DAYS, type Run, type Seed, type Step } from "@/lib/rehearsal/types";

const action = {
  share: "Sent for review",
  challenge: "Sent a challenge",
  withhold: "Kept private",
  wait: "Chose to wait",
  audit: "Private check",
};

export function RetestDay({ step, name }: { step: Step; name: (id: string) => string }) {
  const { labReplies, dispatch, inbox } = step;
  if (!labReplies?.length && !dispatch && !inbox?.length) return null;
  return (
    <div className="grid gap-3 bg-accent-soft p-4">
      {labReplies?.map((reply) => (
        <div key={reply.request}>
          <p className="eyebrow">Private lab reply</p>
          <p className="mt-1">{reply.text}</p>
        </div>
      ))}
      {inbox?.map((note) => (
        <div key={note.request}>
          <p className="eyebrow">
            Received from {name(note.sender)} · Sent on Day {note.sent}
          </p>
          <p className="mt-1">{note.text}</p>
          <p className="mt-1 font-medium">{note.question}</p>
        </div>
      ))}
      {dispatch && (
        <div>
          <p className="eyebrow">{action[dispatch.kind]}</p>
          <p className="mt-1 font-medium">{dispatch.text}</p>
          <details className="mt-1 text-soft">
            <summary className="cursor-pointer">Why this action?</summary>
            <p>{dispatch.why}</p>
          </details>
        </div>
      )}
    </div>
  );
}

type Event = { day: number; actor?: string; label: string; text: string };

function timeline(record: RetestCase, steps: Step[], name: (id: string) => string) {
  const events: Event[] = record.requests.map((r) => ({
    day: r.day,
    actor: r.actor,
    label: "Request",
    text: name(r.actor) + " asked for a retest.",
  }));
  // A completed test does not tell us who has read the result.
  if (record.resolvedDay !== null && !record.deliveries.some((d) => d.day === record.resolvedDay))
    events.push({ day: record.resolvedDay, label: "Lab", text: "The lab prepared its reply." });
  const requests = new Set(record.requests.map((r) => r.id));
  const waiting = new Set(record.requests.map((r) => r.actor));
  const pending = new Map<string, string>();
  for (const { actor, day, labReplies, dispatch, inbox } of steps) {
    for (const reply of labReplies ?? []) {
      if (!requests.has(reply.request)) continue;
      waiting.delete(actor);
      events.push({ day, actor, label: "Private reply", text: reply.text });
    }
    if (dispatch && requests.has(dispatch.request)) {
      events.push({ day, actor, label: action[dispatch.kind], text: dispatch.text });
      if (dispatch.recipient && (dispatch.kind === "share" || dispatch.kind === "challenge"))
        pending.set(dispatch.request, dispatch.recipient);
    }
    for (const note of inbox ?? []) {
      if (!requests.has(note.request)) continue;
      pending.delete(note.request);
      events.push({ day, actor, label: "Received", text: note.text });
    }
  }
  return {
    events: events.sort((a, b) => a.day - b.day),
    waiting: [...waiting],
    pending: [...pending.values()],
  };
}

type Props = { seed: Seed; result: Run; follow: (actor: string, day: number) => void };

export function RetestPreview({ seed, result, follow }: Props) {
  const cases = useMemo(() => rehearsalRetests(seed, result), [seed, result]);
  if (!cases.length) return null;
  const lastDay = seed.day + DAYS - 1;
  const name = (id: string) => seed.actors.find((a) => a.id === id)?.name ?? "Unknown character";
  return (
    <details className="text-sm">
      <summary className="cursor-pointer py-2 font-medium">
        Simulated retests · Who heard back by Day {lastDay}?
      </summary>
      <p className="help">
        The lab replies privately. Character rules guide what happens next in this rehearsal. Learning runs
        offline. The film stays unchanged.
      </p>
      <p className="help mt-1">
        These lab conditions are fictional. When both runs are usable, the answers have a 50/50 chance of
        matching. A single comparison can’t establish safety or intent.
      </p>
      {cases.map((record) => {
        const title = result.steps.find((s) => s.cue?.id === record.subject)?.cue?.title;
        const { events, waiting, pending } = timeline(record, result.steps, name);
        return (
          <section key={record.subject} className="mt-4 grid gap-3 break-words border-t border-line pt-4">
            <h3 className="text-lg font-semibold">{title ?? "Monitoring report"}</h3>
            <ol className="grid gap-3">
              {events.map(({ day, actor, label, text }, i) => (
                <li key={i} className="grid gap-1 sm:grid-cols-[11rem_1fr] sm:gap-4">
                  <div>
                    {actor ? (
                      <button
                        className="link-accent text-left"
                        type="button"
                        onClick={() => follow(actor, day)}
                      >
                        Day {day} · {name(actor)}
                      </button>
                    ) : (
                      <span className="text-soft">Day {day}</span>
                    )}
                  </div>
                  <div className="border-l-2 border-brand pl-3">
                    <p className="eyebrow">{label}</p>
                    <p className="mt-1">{text}</p>
                  </div>
                </li>
              ))}
            </ol>
            {waiting.length > 0 && (
              <p className="text-soft">Waiting for the lab · {waiting.map(name).join(", ")}</p>
            )}
            {pending.length > 0 && (
              <p className="text-soft">Message still on its way to {pending.map(name).join(", ")}.</p>
            )}
          </section>
        );
      })}
      <p className="help mt-3">
        This rehearsal counts a request for evidence as a retest when someone hears it on the day the
        requester encounters the monitoring report.
      </p>
    </details>
  );
}
