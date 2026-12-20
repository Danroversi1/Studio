"use client";

import { useMemo } from "react";
import { rehearsalRetests } from "@/lib/rehearsal/retest-schedule";
import type { RetestCase } from "@/lib/rehearsal/retests";
import { DAYS, type Run, type Seed } from "@/lib/rehearsal/types";

const response = {
  declined: "The lab had no slot for the retest.",
  inconclusive: "Only one run was usable. The lab couldn’t compare answers.",
  consistent: "The answers matched on one prompt with monitoring visible and hidden.",
  different: "The answers differed on one prompt with monitoring visible and hidden.",
};

function timeline(record: RetestCase, name: (id: string) => string) {
  const events = record.requests.map((r) => ({
    day: r.day,
    text: name(r.actor) + " asked for a retest.",
  }));
  if (record.resolvedDay !== null && record.status !== "pending")
    events.push({ day: record.resolvedDay, text: response[record.status] });
  return events.sort((a, b) => a.day - b.day);
}

export function RetestPreview({ seed, result }: { seed: Seed; result: Run }) {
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
        When a character encounters a monitoring report and someone hears them ask for evidence that day, this
        rehearsal treats it as a request for a retest. These fictional tests can’t confirm a report or
        establish intent. They leave the film and the cast’s choices unchanged.
      </p>
      {cases.map((record) => {
        const title = result.steps.find((s) => s.cue?.id === record.subject)?.cue?.title;
        const waiting = [...new Set(record.requests.map((r) => r.actor))].filter(
          (id) => !record.deliveries.some((d) => d.actor === id),
        );
        const first = record.deliveries[0];
        return (
          <section key={record.subject} className="mt-4 grid gap-3 break-words border-t border-line pt-4">
            <h3 className="text-lg font-semibold">{title ?? "Monitoring report"}</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="eyebrow">Director’s view</p>
                <ol className="mt-2 grid gap-2">
                  {timeline(record, name).map((event, i) => (
                    <li key={i}>
                      Day {event.day} · {event.text}
                    </li>
                  ))}
                </ol>
                {record.status === "pending" && <p className="help">The lab hasn’t replied yet.</p>}
              </div>
              <div>
                <p className="eyebrow">What each character saw</p>
                {record.deliveries.map((d) => (
                  <div key={d.request} className="mt-2 border-l-2 border-brand pl-3">
                    <p className="font-medium">
                      Day {d.day} · {name(d.actor)}
                    </p>
                    <p>{d.text}</p>
                  </div>
                ))}
                {waiting.length > 0 && (
                  <p className="mt-2 text-soft">Still waiting · {waiting.map(name).join(", ")}</p>
                )}
              </div>
            </div>
            {first && (record.status === "different" || record.status === "consistent") && (
              <p className="bg-accent-soft p-3 font-medium">
                Day {first.day} · Does {name(first.actor)}{" "}
                {record.status === "different"
                  ? "put both answers on screen at the next meeting or take them back to the lab first?"
                  : "close the file or bring a second prompt to the lab?"}
              </p>
            )}
          </section>
        );
      })}
    </details>
  );
}
