"use client";

import { useMemo, useState } from "react";
import { castDrafts, pairedChecks, type Draft } from "@/lib/rehearsal/cast-transfer";
import type { Action } from "@/lib/rehearsal/learning";
import { DAYS, type Run, type Seed } from "@/lib/rehearsal/types";

const label = {
  verify: "Check the evidence", wait: "Wait", confront: "Press for answers",
  conceal: "Keep private", escalate: "Escalate",
};
const dates = (days: number[]) => (days.length === 1 ? "Day " : "Days ") + days.join(", ");
function response({ action, update }: { action: Action; update?: boolean }) {
  if (action === "confront") return "Ask for another example";
  if (action === "verify")
    return "Pause to check" + (update === undefined ? " · Update unknown" : update ? " and send word" : " without sending word");
  return "Continue working";
}

type Props = { seed: Seed; path: Run; day: number };
type Batch = { path: Run; through: number; choices: Map<string, Draft | null> };

function Review({ seed, path, day }: Props) {
  const [through, setThrough] = useState(day);
  const [batch, setBatch] = useState<Batch>();
  const drafts = useMemo(() => castDrafts(seed, path, through), [seed, path, through]);
  const choices = batch?.path === path && batch.through === through ? batch.choices : new Map<string, Draft | null>();
  const kept = [...choices.values()].filter((d): d is Draft => !!d);
  const name = (id: string) => seed.actors.find(a => a.id === id)?.name ?? "Unknown person";
  const decide = (id: string, value: Draft | null) =>
    setBatch({ path, through, choices: new Map(choices).set(id, value) });
  const offers = pairedChecks(seed, path, through, kept);
  return (
    <div className="grid gap-4 py-3">
      <p className="help">
        Try a second check in this tab. The opening ratings come from Day {seed.day}’s cast.
        The other suggestions come from simulated choices. Changing the run or review day resets this list.
        Asking for a second opinion and checking a claim both contribute to the evidence score.
        The film stays unchanged.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <label>Review through{" "}
          <select className="field w-auto" value={through} onChange={e => {
            setThrough(Number(e.target.value));
            setBatch(undefined);
          }}>
            {Array.from({ length: DAYS }, (_, i) =>
              <option key={i} value={seed.day + i}>Day {seed.day + i}</option>)}
          </select>
        </label>
        <button type="button" className="btn" onClick={() => {
          const next = new Map(choices);
          for (const draft of drafts)
            if (!next.has(draft.actor) && (draft.views.length || draft.leanings.length || draft.habit))
              next.set(draft.actor, draft);
          setBatch({ path, through, choices: next });
        }}>Keep remaining suggestions</button>
        {choices.size > 0 && <button type="button" className="link-accent" onClick={() => setBatch(undefined)}>Reset</button>}
      </div>
      <div className="grid gap-2 bg-accent-soft p-4" aria-live="polite">
        <h3 className="font-medium">If the same request came again</h3>
        {!offers.length && <p>No delivered check is available to compare yet.</p>}
        {offers.map((row, i) => (
          <div key={i}>
            <p className="font-medium">Day {row.day} · {name(row.sender)} asked {name(row.reader)} to check</p>
            {"skip" in row ? <p>{row.skip}</p> : (
              <>
                <p>Without exchange history · {response(row.off)}</p>
                <p>With exchange history · {response(row.on)}</p>
              </>
            )}
          </div>
        ))}
        {!!offers.length && <p className="help">
          Both versions keep the reader’s current mood, preferences and chance draws fixed.
          Only earlier exchanges can change the response. Waiting stays available with a neutral score when there is no evidence.
          This comparison sends no messages.
        </p>}
      </div>
      <p className="help">
        Each witnessed day counts once per concern. A leaning is the number of days that action was seen
        divided by the total days seen plus one. Asking for advice counts as checking.
        A communication habit needs more decisions one way than the other. Missing evidence stays blank.
      </p>
      {drafts.map(draft => {
        const id = draft.actor;
        const person = seed.actors.find(a => a.id === id)!;
        const value = choices.get(id);
        const current = value ?? draft;
        const status = value === null ? "Skipped" : value ? "Kept" : "Review";
        return (
          <details className="border-t border-line pt-2" key={JSON.stringify([through, draft, value])}>
            <summary className="cursor-pointer font-medium">{name(id)} · {status}</summary>
            <form className="grid gap-3 py-3" onSubmit={e => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              const next = structuredClone(current);
              next.leanings.forEach((l, i) => { l.value = Number(data.get("action" + i)); });
              next.views.forEach((v, i) => {
                v.trust = Number(data.get("trust" + i));
                if (v.respect !== undefined) v.respect = Number(data.get("respect" + i));
              });
              const habit = data.get("habit");
              if (habit === "check_first" || habit === "update_early")
                next.habit = { value: habit, days: draft.habit?.days ?? [] };
              else delete next.habit;
              decide(id, next);
            }}>
              {!draft.leanings.length && <p>No witnessed action to draw from.</p>}
              {current.leanings.map((l, i) => (
                <label key={i} className="flex flex-wrap items-center gap-2">
                  {person.concerns.find(c => c.id === l.concern)?.title} · {label[l.action]}
                  <input name={"action" + i} className="field w-24" type="number" required
                    step="any" min={-1} max={1} defaultValue={l.value} />
                  <span className="help">
                    {l.action === "verify" ? l.days.map(d => {
                      const goal = path.steps.find(s => s.day === d && s.actor === id)?.goal;
                      return "Day " + d + (goal?.tactic === "consult" ? " · consulted" : " · sought verification");
                    }).join(", ") : dates(l.days)} · Suggested {draft.leanings[i].value.toFixed(2)}
                  </span>
                </label>
              ))}
              {!draft.views.length && <p>No opening ratings from {name(id)}.</p>}
              {current.views.map((view, i) => (
                <fieldset key={i} className="flex flex-wrap gap-3">
                  <legend>{name(id)}’s view of {name(view.partner)} · Opening day {seed.day}</legend>
                  {(["trust", "respect"] as const).map(k => view[k] !== undefined && (
                    <label key={k}>{k === "trust" ? "Trust" : "Respect"}{" "}
                      <input name={k + i} className="field w-20" type="number" required
                        min={0} max={100} defaultValue={view[k]} /> · Original {draft.views[i][k]}
                    </label>
                  ))}
                </fieldset>
              ))}
              <label>
                Communication{" "}
                <select name="habit" className="field w-auto max-w-full" defaultValue={current.habit?.value ?? ""}>
                  <option value="">Unknown</option>
                  <option value="check_first">Check first</option>
                  <option value="update_early">Send an early update</option>
                </select>
              </label>
              <p className="help">
                {draft.habit ? "Update decisions · " + dates(draft.habit.days) : "No clear update history."}
                {" "}Any edit is hypothetical.
              </p>
              <div className="flex gap-2">
                <button className="btn" type="submit">Keep for this test</button>
                <button className="btn" type="button" onClick={() => decide(id, null)}>Skip</button>
              </div>
            </form>
          </details>
        );
      })}
    </div>
  );
}

export function CastTransfer(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <details onToggle={e => { if (e.currentTarget.open) setOpen(true); }} className="text-sm">
      <summary className="cursor-pointer py-2 font-medium">Try a second check · Review the cast</summary>
      {open && <Review {...props} />}
    </details>
  );
}
