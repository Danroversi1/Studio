"use client";

import { useState, useTransition } from "react";
import type { ReviewPage, Verdict } from "@/lib/rehearsal/judge-batches";
import { judgeReports, type ReviewResult } from "./judge-actions";

const labels: Record<Verdict, string> = {
  quiet: "Quiet",
  lead: "Possible lead",
  investigate: "Worth investigating",
};

type Props = {
  project: string;
  pages: ReviewPage[];
  actor: string;
  name: string;
  day: number;
  follow: (day: number) => void;
};

export function JudgeControls({ project, pages, actor, name, day, follow }: Props) {
  const [calls, setCalls] = useState<Record<string, ReviewResult>>({});
  const [pending, start] = useTransition();
  const own = pages.filter((p) => p.actor === actor);
  const available = [...new Set(own.map((p) => p.day))];
  if (!own.length) return null;

  function request(key: string) {
    start(async () => {
      const result = await judgeReports(project, key).catch(() => ({
        error: "No answer received. Check run history before retrying.",
      }));
      setCalls((old) => ({ ...old, [key]: result }));
    });
  }

  return (
    <details className="border-t border-line pt-3 text-sm">
      <summary className="cursor-pointer font-medium">Did the rules miss a story for {name}?</summary>
      <p className="help mt-2">
        Compare headlines with active concerns on the first day they were available. Each batch sends one
        character’s headlines, concerns, linked priorities and rules to the AI provider and uses the film
        budget. Answers stay outside the simulation.
      </p>
      <label className="my-3 flex items-center gap-2">
        Available days
        <select
          className="field w-auto"
          disabled={pending}
          value={available.includes(day) ? day : ""}
          onChange={(e) => follow(Number(e.target.value))}
        >
          <option value="" disabled>
            Choose a day
          </option>
          {available.map((d) => (
            <option value={d} key={d}>
              Day {d}
            </option>
          ))}
        </select>
      </label>
      {own
        .filter((p) => p.day === day)
        .map(({ key, count, incompleteRules, oversized }, index) => {
          if (oversized)
            return (
              <p key={key} className="text-soft">
                Batch {index + 1} is too long to compare without cutting part of the source. No AI call is
                available.
              </p>
            );
          const answer = calls[key];
          return (
            <div key={key} className="grid gap-2 py-2" aria-live="polite">
              <p>
                Batch {index + 1} · {count} headline and concern {count === 1 ? "pair" : "pairs"}
              </p>
              {incompleteRules && (
                <p className="text-soft">Some reaction rules exceed the context limit and are omitted.</p>
              )}
              {!answer ? (
                <button type="button" className="btn w-fit" disabled={pending} onClick={() => request(key)}>
                  {pending ? "Checking…" : "Compare with AI · 1 call"}
                </button>
              ) : "error" in answer ? (
                <p role="alert">{answer.error}</p>
              ) : (
                <ul className="divide-y divide-line">
                  {answer.rows.map((row, i) => (
                    <li key={i} className="py-2 break-words">
                      <p className="font-medium">{row.title}</p>
                      <p className="text-soft">{row.aim}</p>
                      <p>
                        Rules · {labels[row.baseline]} &nbsp; AI · {labels[row.verdict]}
                      </p>
                      {row.question && <p className="mt-1">{row.question}</p>}
                      {row.quote && (
                        <details>
                          <summary className="cursor-pointer">Which words?</summary>“{row.quote}”
                        </details>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
    </details>
  );
}
