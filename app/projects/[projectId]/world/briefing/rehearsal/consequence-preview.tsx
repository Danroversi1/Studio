"use client";

import { useRef, useState } from "react";
import type { ConsequencePage, ConsequenceResult } from "@/lib/rehearsal/consequence-page";
import { readConsequence } from "./consequence-actions";

type Props = { project: string; pages: ConsequencePage[] };

export function ConsequencePreview({ project, pages }: Props) {
  if (!pages.length) return null;
  // Remount on a different snapshot. A late response belongs to its original rehearsal.
  const snapshot = JSON.stringify([project, pages.map((p) => p.key)]);
  return <Readings key={snapshot} project={project} pages={pages} />;
}

function Readings({ project, pages }: Props) {
  const [results, setResults] = useState<Record<string, ConsequenceResult>>({});
  const [pending, setPending] = useState<string>();
  const busy = useRef(false);

  async function read(key: string) {
    if (busy.current || results[key]) return;
    busy.current = true;
    setPending(key);
    try {
      const result = await readConsequence(project, key);
      setResults((old) => ({ ...old, [key]: result }));
    } catch {
      const error = "No answer received. Check the film’s run history before trying again.";
      setResults((old) => ({ ...old, [key]: { error } }));
    } finally {
      busy.current = false;
      setPending(undefined);
    }
  }

  return (
    <details className="border-t border-line pt-3 text-sm">
      <summary className="cursor-pointer font-medium">What did they learn?</summary>
      <p className="help mt-2">
        Each reading uses one AI call from the film budget. The AI sees what this character observed, their
        earlier actions and their goals. Each comparison starts from the original rehearsal and tests one
        reading. Nothing is saved to the story.
      </p>
      <ul className="divide-y divide-line">
        {pages.map((p) => {
          const result = results[p.key];
          return (
            <li key={p.key} className="grid gap-2 break-words py-3">
              <p className="eyebrow">
                {p.actor} · Day {p.day} · {p.kind === "silence" ? "No reply yet" : "Observation"}
              </p>
              <p className="text-soft">
                Day {p.actionDay} · {p.action}
              </p>
              <p>{p.text}</p>
              {p.kind === "silence" && (
                <p className="help">Silence leaves it open whether the message was read or acted on.</p>
              )}
              <div className="grid gap-2" aria-live="polite">
                {!result ? (
                  <button
                    type="button"
                    className="btn w-fit"
                    disabled={!!pending}
                    onClick={() => read(p.key)}
                  >
                    {pending === p.key ? "Reading…" : `How might ${p.actor} read this? · 1 AI call`}
                  </button>
                ) : "error" in result ? (
                  <p role="alert">{result.error}</p>
                ) : (
                  <>
                    <div className="grid gap-1 bg-accent-soft p-3">
                      <p className="eyebrow">
                        {result.timing ? "Tentative belief from timing alone" : "Possible belief"}
                      </p>
                      <p>{result.belief ? `“${result.belief}”` : "No clear connection."}</p>
                      <p className="text-soft">{result.reason}</p>
                    </div>
                    {p.baseline || result.next ? (
                      <>
                        <p className="font-medium">
                          {result.changed
                            ? "The next decision changes."
                            : "The next decision stays the same."}
                        </p>
                        <dl className="grid gap-2 sm:grid-cols-2">
                          {[
                            { label: "Same evidence, no new lesson", move: p.baseline },
                            { label: "With this reading", move: result.next },
                          ].map(({ label, move }) => (
                            <div key={label} className="border-l-2 border-line pl-3">
                              <dt className="text-soft">{label}</dt>
                              <dd>{move ? `Day ${move.day} · ${move.text}` : "No later decision."}</dd>
                            </div>
                          ))}
                        </dl>
                      </>
                    ) : (
                      <p>No later decision in this rehearsal can test the effect of this reading.</p>
                    )}
                    {result.before != null && result.after != null && (
                      <details className="text-soft">
                        <summary className="cursor-pointer">Action preference</summary>
                        <p>
                          Before {result.before} · After {result.after}
                        </p>
                      </details>
                    )}
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </details>
  );
}
