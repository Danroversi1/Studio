"use client";

import { InfluencePanel } from "./influence-panel";
import { Perspectives } from "./perspectives";
import { suggestEvidence } from "@/app/projects/[projectId]/evidence-actions";
import type { Signal } from "@/lib/characters/concern-evidence";
import { useState, useTransition } from "react";
import { openConcerns, approveConcern } from "@/app/projects/[projectId]/concern-actions";
import {
  actions,
  concernsAt,
  levelAt,
  type Decision,
  type Desk,
  type Target,
  type Concern,
  type Action,
  type Entry,
} from "@/lib/characters/concerns";

function EntryLine({ entry: e }: { entry: Entry }) {
  return (
    <li className="border-l pl-3 py-1">
      <div className="text-xs text-muted">
        Day {e.day} · {actions[e.action]} · {e.intensity}/100
      </div>
      <p>{e.note.replace(/^\[(?:market|news):[a-f0-9:-]+\] /, "")}</p>
      {e.event_id && (
        <p className="text-xs text-muted">
          Event · Day {e.event_day} · {e.event_title}
        </p>
      )}
      {e.withdrawn_at && <p>Withdrawn · {e.withdrawal_reason}</p>}
    </li>
  );
}

type EditorProps = { desk: Desk; concern?: Concern; save: (d: Decision) => void };
function Editor({ desk, concern: c, save }: EditorProps) {
  const options: Action[] = c
    ? c.resolved
      ? ["reopen", "withdraw"]
      : [
          ...(c.intensity < 100 ? ["reinforce" as const] : []),
          ...(c.intensity > 0 ? ["counter" as const] : []),
          "resolve",
          "withdraw",
        ]
    : ["open"];
  const [action, setAction] = useState<Action>(options[0]);
  const withdraw = action === "withdraw";
  const min = action === "counter" ? 0 : action === "reinforce" ? (c?.intensity ?? 0) + 1 : 1;
  const max = action === "counter" ? (c?.intensity ?? 1) - 1 : 100;
  const events = desk.events.filter((e) => !c?.history.some((h) => h.event_id === e.id));
  return (
    <form
      className="grid gap-3 bg-panel-2 p-3 rounded-lg mt-3"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const field = (key: string) => String(data.get(key) ?? "");
        save({
          day: desk.day,
          action,
          note: field("note"),
          event: field("event"),
          intensity: Number(field("intensity")),
          ...(c
            ? { root: c.root.id, previous: c.last.id }
            : {
                title: field("title"),
                condition: field("condition"),
                kind: field("kind"),
                stake: field("stake"),
                fade: Number(field("fade")),
                share: data.has("share"),
              }),
        });
      }}
    >
      {c ? (
        <label>
          Change
          <select className="field" value={action} onChange={(e) => setAction(e.target.value as Action)}>
            {options.map((a) => (
              <option key={a} value={a}>
                {actions[a]}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <>
          <label>
            Kind
            <select className="field" name="kind">
              <option>Fear</option>
              <option>Aspiration</option>
            </select>
          </label>
          <label>
            What stays with them?
            <input className="field" name="title" required maxLength={180} />
          </label>
          {desk.stakes.length > 0 && (
            <label>
              Related stake
              <select className="field" name="stake">
                <option value="">No linked stake</option>
                {desk.stakes.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.body}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            What would resolve it?
            <textarea className="field" name="condition" required maxLength={400} />
          </label>
          <label>
            Persistence
            <select className="field" name="fade">
              {[0, 2, 5, 10].map((f) => (
                <option key={f} value={f}>
                  {f ? "Fade by " + f + " points per quiet story day" : "Hold until changed"}
                </option>
              ))}
            </select>
          </label>
          <label>
            <input type="checkbox" name="share" /> Use as subtext in director room exercises. The model
            receives the title, kind and intensity. Generated lines may reflect this and are logged for
            collaborators with access to runs.
          </label>
        </>
      )}
      <div key={action} className="grid min-w-0 gap-3">
        {withdraw ? (
          <p>
            Removes the latest entry from all story days, including past views. The original and reason stay
            in corrections.
          </p>
        ) : (
          <>
            {action === "resolve" ? (
              <p>Close this concern at zero intensity.</p>
            ) : (
              <label>
                New intensity ({min}–{max})
                <input type="number" className="field" name="intensity" min={min} max={max} required />
              </label>
            )}
            {events.length > 0 && (
              <label>
                Approved event involving this character
                <select className="field" name="event">
                  <option value="">Director note only</option>
                  {events.map((e) => (
                    <option key={e.id} value={e.id}>
                      Day {e.day} · {e.title}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </>
        )}
        <label>
          {withdraw ? "Reason for correction" : c ? "What changed?" : "How did it begin?"}
          <textarea className="field" required name="note" maxLength={600} />
        </label>
      </div>
      <button className="btn-primary" type="submit">
        {withdraw ? "Approve withdrawal" : c ? "Approve change" : "Approve concern"} · Day {desk.day}
      </button>
    </form>
  );
}

function Evidence({ desk, concern: c, save, target }: EditorProps & { concern: Concern; target: Target }) {
  const [busy, start] = useTransition();
  const [result, setResult] = useState<Awaited<ReturnType<typeof suggestEvidence>>>();
  const [failed, setFailed] = useState(false);
  const [pick, setPick] = useState<Signal>();
  const [message, notify] = useState("");
  function check(message = "") {
    notify(message);
    start(async () => {
      setPick(undefined);
      setFailed(false);
      setResult(undefined);
      try {
        setResult(await suggestEvidence(target, desk.day, c.root.id, c.last.id));
      } catch {
        setFailed(true);
      }
    });
  }
  return (
    <div className="grid min-w-0 gap-2">
      <button type="button" className="btn justify-self-start" disabled={busy} onClick={() => check()}>
        {busy ? "Checking…" : result ? "Check again" : "Check for evidence & market influences"}
      </button>
      {message && <p role="status">{message}</p>}
      {result && (
        <InfluencePanel
          scope={{ ...target, day: desk.day, root: c.root.id, previous: c.last.id }}
          result={result}
          refresh={check}
        />
      )}
      {result && (
        <p className="text-xs text-muted">
          {result.noCoverage
            ? "No media snapshots in reach. Market influences can still apply."
            : "News suggestions need two shared words from the concern or stake."}
        </p>
      )}
      {failed && (
        <p role="alert">Couldn’t check evidence. Reload the panel to check the day and latest approval.</p>
      )}
      {result && (
        <p className="text-xs text-muted" role="status">
          {result.through
            ? "Through " +
              result.through +
              " · Seven days of this character’s coverage and the latest daily change in linked markets. " +
              (result.signals.length
                ? "Check the source. Coverage doesn’t establish what they read. A price move doesn’t explain why it moved. Count a shared development once."
                : "No unused matches. Check the media bubble, stake links and daily readings.")
            : "Set the film’s timeline anchor or collect its first media coverage to date the evidence."}
        </p>
      )}
      {result?.signals.map((s) => (
        <div key={s.key} className="rounded-lg bg-panel-2 p-3 grid min-w-0 gap-2">
          <div className="text-xs text-muted">
            {s.date} · {s.source}
          </div>
          <p className="font-medium">{s.title}</p>
          <p className="text-xs">{s.reason}</p>
          <div className="flex items-center flex-wrap gap-3">
            {s.url && (
              <a className="text-accent underline" href={s.url} target="_blank" rel="noopener noreferrer">
                Open source ↗
              </a>
            )}
            <button type="button" className="btn" onClick={() => setPick(pick === s ? undefined : s)}>
              {pick === s ? "Cancel review" : "Review evidence"}
            </button>
          </div>
          {pick === s && <EvidenceForm signal={s} desk={desk} concern={c} save={save} />}
        </div>
      ))}
    </div>
  );
}

function EvidenceForm({
  signal,
  desk,
  concern: c,
  save,
}: EditorProps & { concern: Concern; signal: Signal }) {
  const [action, set] = useState<"reinforce" | "counter" | "">(
    signal.suggested === "reinforce" && c.intensity < 100
      ? "reinforce"
      : signal.suggested === "counter" && c.intensity > 0
        ? "counter"
        : "",
  );
  const min = action === "counter" ? 0 : c.intensity + 1,
    max = action === "counter" ? c.intensity - 1 : 100;
  return (
    <form
      className="grid min-w-0 gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!action) return;
        const data = new FormData(e.currentTarget);
        save({
          day: desk.day,
          action,
          root: c.root.id,
          previous: c.last.id,
          intensity: Number(data.get("intensity")),
          note: String(data.get("note") ?? ""),
          evidence: JSON.stringify(signal),
        });
      }}
    >
      <label>
        Effect on intensity · currently {c.intensity}
        <select
          required
          className="field"
          value={action}
          onChange={(e) => set(e.target.value as typeof action)}
        >
          <option value="">Choose the effect</option>
          {c.intensity < 100 && <option value="reinforce">Reinforces</option>}
          {c.intensity > 0 && <option value="counter">Counters</option>}
        </select>
      </label>
      {action && (
        <label>
          New intensity ({min}–{max})
          <input key={action} className="field" name="intensity" type="number" min={min} max={max} required />
        </label>
      )}
      <label>
        What did they take from it?
        <textarea name="note" className="field" maxLength={200} required />
      </label>
      <button className="btn-primary" disabled={!action}>
        Approve evidence · Day {desk.day}
      </button>
    </form>
  );
}

export function Concerns({ project, character, name }: Target & { name: string }) {
  const [desk, setDesk] = useState<Desk | null>(null);
  const [day, setDay] = useState(0);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const target = { project, character };
  function load(decision?: Decision) {
    start(async () => {
      setError("");
      if (decision) {
        try {
          const problem = await approveConcern(target, decision);
          if (problem) {
            setError(problem);
            return;
          }
        } catch {
          setDesk(null);
          setError("Couldn’t confirm the change. Open concerns again to check the history.");
          return;
        }
      }
      try {
        const next = await openConcerns(target);
        setDay(next.day);
        setDesk(next);
      } catch {
        setDesk(null);
        setError(
          (decision ? "Saved. " : "") +
            "Couldn’t load concerns. Check director access and the database migration.",
        );
      }
    });
  }
  const list = desk ? concernsAt(desk.entries, day) : [];
  const corrections = desk?.entries.filter((e) => e.day <= day && e.withdrawn_at) ?? [];
  const editable = desk?.day === day;
  return (
    <section
      className="panel flex flex-col gap-3 p-5 text-sm break-words"
      id="concerns"
      aria-label="Concerns"
      aria-busy={busy}
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h2 className="font-semibold">Concerns</h2>
        <button className="btn" disabled={busy} onClick={() => (desk ? setDesk(null) : load())}>
          {busy ? "Working…" : desk ? "Close panel" : "Open concerns"}
        </button>
      </div>
      <p className="text-muted">
        Fears and aspirations {name} carries from one story day to the next. Intensity can fade to zero. Only
        you can resolve a concern. Stress, happiness and mood stay unchanged.
      </p>
      {error && <p role="alert">{error}</p>}
      {desk && (
        <fieldset key={desk.day} disabled={busy} className="grid min-w-0 gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <label>
              Through day{" "}
              <input
                className="w-20 border bg-transparent rounded p-1"
                type="number"
                min={1}
                max={desk.day}
                value={day || ""}
                onChange={(e) => setDay(Math.min(desk.day, Math.max(0, Math.floor(Number(e.target.value)))))}
                onBlur={() => {
                  if (!day) setDay(desk.day);
                }}
              />
            </label>
            <button className="btn" onClick={() => load()}>
              Reload day {desk.day}
            </button>
          </div>
          {editable ? (
            <details key={desk.entries.length}>
              <summary className="cursor-pointer font-medium text-accent">New concern</summary>
              <Editor desk={desk} save={load} />
            </details>
          ) : (
            <p>Past days are read-only.</p>
          )}
          {!list.length && <p className="text-muted">No concerns recorded through this day.</p>}
          {list.length > 0 && desk.perspectives === null && (
            <p className="text-xs text-muted">
              Saved interpretations could not be loaded. You can still work with concerns.
            </p>
          )}
          {list.map((c) => {
            const { root, history, intensity, resolved, last } = c;
            const fade = root.fade ?? 0;
            return (
              <article key={root.id} className="grid min-w-0 gap-2 border-t pt-3">
                <div className="text-xs text-muted">
                  {root.kind} · {resolved ? "Resolved" : intensity ? "Open" : "Dormant"} · Since day{" "}
                  {root.day}
                  {root.use_in_room ? " · Room subtext enabled" : ""}
                </div>
                <div className="flex gap-2 justify-between">
                  <h3 className="font-semibold">{root.title}</h3>
                  <strong>{intensity}/100</strong>
                </div>
                <meter min={0} max={100} value={intensity} aria-label="Intensity" className="w-full" />
                {!resolved && (
                  <p className="text-xs text-muted">
                    {fade
                      ? "Fades " +
                        fade +
                        " per quiet day · " +
                        levelAt(last, fade, day + 3) +
                        " after three more quiet days"
                      : "Holds until changed"}
                  </p>
                )}
                <p>Resolution · {root.settle_when}</p>
                {root.stake_id && (
                  <p>Stake · {desk.stakes.find((s) => s.id === root.stake_id)?.body ?? "Unavailable"}</p>
                )}
                <ol className="grid gap-2">
                  {history.map((e) => (
                    <EntryLine key={e.id} entry={e} />
                  ))}
                </ol>
                {desk.perspectives && (
                  <Perspectives
                    target={target}
                    name={name}
                    data={desk.perspectives}
                    concern={c}
                    day={day}
                    editable={editable}
                    refresh={() => load()}
                  />
                )}
                {editable && !resolved && (
                  <Evidence
                    key={desk.day + ":" + last.id}
                    desk={desk}
                    target={target}
                    concern={c}
                    save={load}
                  />
                )}
                {editable && (
                  <details key={last.id}>
                    <summary className="cursor-pointer text-accent">Update or correct</summary>
                    <Editor desk={desk} concern={c} save={load} />
                  </details>
                )}
              </article>
            );
          })}
          {editable && corrections.length > 0 && (
            <details>
              <summary className="cursor-pointer">Corrections ({corrections.length})</summary>
              <ul>
                {corrections.map((e) => (
                  <li key={e.id}>
                    {desk.entries.find((x) => x.id === e.root_id)?.title}
                    <ul>
                      <EntryLine entry={e} />
                    </ul>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </fieldset>
      )}
    </section>
  );
}
