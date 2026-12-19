"use client";
import { citesPriority, takeQuestion } from "@/lib/rehearsal/take-choices";
import { reactionIdeas } from "@/lib/characters/reactions";
import { SceneSeeds, RuleDraft } from "./scene-seeds";
import { useRef, useState, useTransition } from "react";
import {
  openRoom,
  playTurn,
  recordBeat,
  withdrawBeat,
  withdrawalHistory,
} from "@/app/projects/[projectId]/room-actions";
import { activeValues, kinds, modes, type Arc, type Kind, type Mode, type Turn } from "@/lib/characters/room";
import { fictionalDate, isTracked } from "@/lib/sim/rules";
import { tally } from "@/lib/characters/state";

const hints: Record<Mode, string> = {
  Interview: "What are you hoping I won’t ask you about?",
  Diary: "Write about the moment you wish you could take back.",
  Rehearsal: "I know you were there. Look at me and tell me what happened.",
  "What if": "Suppose the future you fear most suddenly became likely. What would you do first?",
};
const effects: Record<Kind, string> = {
  Expression: "Keep a voice sample. The claim stays unconfirmed.",
  Revelation: "Establish something this character knows from this day.",
  Exception: "Keep the action without changing a value.",
  Deception: "Record the claim as a lie. Leave the truth open.",
  Transformation: "Replace the linked commitment from this day. Earlier days keep their version.",
  Commitment: "Name a value in the character’s public words.",
  Stake: "Describe a possible future tied to a commitment. Negative scores mean they dread it.",
  Audience: "Track what the audience has learned. This note stays out of rehearsal.",
};
type Props = { profile: Record<string, string>; project: string; character: string; name: string; approve: boolean; ready: boolean };
export function Room(props: Props) {
  const [arc, setArc] = useState<Arc>();
  const [busy, start] = useTransition();
  const [error, setError] = useState(false);
  return (
    <section className="panel p-5 space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <p className="eyebrow">Character development</p>
          <h3 className="text-lg">{props.name} · Rehearsal room</h3>
        </div>
        <button
          className="btn"
          disabled={busy}
          onClick={() =>
            arc
              ? setArc(undefined)
              : start(async () => {
                  setError(false);
                  try {
                    setArc(await openRoom({ project: props.project, character: props.character }));
                  } catch {
                    setError(true);
                  }
                })
          }
        >
          {busy ? "Opening…" : arc ? "Close and clear session" : "Explore character"}
        </button>
      </div>
      {error && <p role="alert">Character history could not load. Check access and the room migration.</p>}
      {arc && <Session {...props} arc={arc} setArc={setArc} />}
    </section>
  );
}

function Session({
  profile,
  project,
  character,
  name,
  approve,
  ready,
  arc,
  setArc,
}: Props & { arc: Arc; setArc: (a: Arc) => void }) {
  const target = { project, character };
  const compareTake = useRef<((line: string) => void) | null>(null);
  const cueBox = useRef<HTMLTextAreaElement>(null);
  const [day, setDay] = useState(arc.today),
    [mode, setMode] = useState<Mode>("Interview");
  const [turns, setTurns] = useState<Turn[]>([]),
    [question, setQuestion] = useState("");
  const [kind, setKind] = useState<Kind>("Commitment"),
    [body, setBody] = useState(""),
    [parent, setParent] = useState("");
  const [source, setSource] = useState<string | null>(null),
    [notice, setNotice] = useState("");
  const [busy, start] = useTransition();
  const [editing, setEditing] = useState(false);
  const [audit, setAudit] = useState<Awaited<ReturnType<typeof withdrawalHistory>> | null>(null);
  const [correction, setCorrection] = useState("");
  const values = activeValues(arc.beats, day);
  const weight = kind === "Commitment" || kind === "Transformation" || kind === "Stake";
  const state = tally(arc.initial, arc.changes, day);
  const dates = [...new Set([1, arc.today, ...arc.changes.map((c) => c.day)])].sort((a, b) => a - b);
  const x = (d: number) => (arc.today === 1 ? 0 : (600 * (d - 1)) / (arc.today - 1));
  function reset() {
    compareTake.current = null;
    setCorrection("");
    setTurns([]);
    setQuestion("");
    setNotice("");
    setEditing(false);
    setSource(null);
    setBody("");
    setParent("");
  }
  function draft(t?: Turn) {
    setSource(t?.run ?? null);
    setBody(t?.line ?? "");
    setKind(t ? "Expression" : "Commitment");
    setParent("");
    setEditing(true);
    setNotice("");
  }
  function fromProfile(text: string, root = "") {
    draft();
    setKind(root ? "Stake" : "Commitment");
    setParent(root);
    setBody(text);
  }
  function ask() {
    const q = question.trim() || hints[mode];
    setNotice("");
    start(async () => {
      try {
        const result = await playTurn(
          target,
          day,
          mode,
          q,
          turns.map(({ question, line }) => ({ question, line })),
        );
        if ("error" in result) return setNotice(result.error);
        compareTake.current?.(result.turn.line);
        compareTake.current = null;
        setTurns([...turns, result.turn]);
        setQuestion("");
      } catch {
        setNotice("Could not load this turn. Check your connection.");
      }
    });
  }
  return (
    <fieldset disabled={busy} className="space-y-4 min-w-0 text-sm break-words">
      <div className="border border-line p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <strong>Character arc</strong>
          <span>
            Day {day} of {arc.today} · {fictionalDate(arc.start, day) ?? "Story time"}
          </span>
        </div>
        {isTracked(arc.role) ? (
          <>
            <div className="flex gap-5 font-mono text-xs">
              <span className="text-accent">Stress {state.stress}</span>
              <span>Happiness {state.happiness}</span>
            </div>
            {arc.today > 1 && (
              <svg
                viewBox="-3 -4 606 108"
                className="w-full max-h-36"
                preserveAspectRatio="none"
                role="img"
                aria-label="Stress in accent color and happiness dashed, from minus 100 to 100"
              >
                <path d="M0 50H600" stroke="currentColor" opacity=".25" />
                {(["stress", "happiness"] as const).map((k) => (
                  <path
                    key={k}
                    fill="none"
                    stroke="currentColor"
                    className={k === "stress" ? "text-accent" : "text-text"}
                    strokeWidth="2"
                    strokeDasharray={k === "stress" ? undefined : "5 4"}
                    d={dates
                      .map(
                        (d, i) =>
                          (i ? "H" + x(d) + "V" : "M0 ") + (50 - tally(arc.initial, arc.changes, d)[k] / 2),
                      )
                      .join(" ")}
                  />
                ))}
                <path d={"M" + x(day) + " 0v100"} stroke="currentColor" opacity=".6" />
              </svg>
            )}
          </>
        ) : (
          <p className="text-muted">This role has no tracked emotional scores.</p>
        )}
        <input
          aria-label="Story day"
          type="range"
          min="1"
          max={arc.today}
          value={day}
          className="w-full"
          disabled={editing || arc.today === 1}
          onChange={(e) => {
            reset();
            setDay(+e.target.value);
          }}
        />
        <p className="text-xs text-muted">
          Changing day or mode clears the conversation. Earlier days keep identity and voice. Knowledge and
          relationships need dated records.
        </p>
        <details>
          <summary className="cursor-pointer">What changed through day {day}?</summary>
          <ol className="mt-2 space-y-2 max-h-56 overflow-auto">
            {[
              ...arc.changes.map((c) => ({
                day: c.day,
                body:
                  c.kind + " · Stress " + c.d_stress + " / Happiness " + c.d_happiness + " · " + (c.note ?? ""),
              })),
              ...arc.knowledge,
              ...arc.beats.map((b) => ({ day: b.day, body: b.kind + " · " + b.body })),
            ]
              .filter((c) => c.day <= day)
              .sort((a, b) => b.day - a.day)
              .map((c, i) => (
                <li key={i}>
                  <span className="text-accent">Day {c.day}</span> · {c.body}
                </li>
              ))}
          </ol>
          <p className="text-xs text-muted">
            Only recorded changes appear here. Audience notes stay separate from character knowledge.
          </p>
        </details>
        {approve && (
          <details>
            <summary className="cursor-pointer">Correct an approved record</summary>
            <p className="text-xs text-muted">
              Withdrawal removes a record from every story day and clears this take. Existing drafts and the audit
              history remain. To show a genuine change over time, use Transformation.
            </p>
            {arc.beats
              .filter((b) => b.day <= day)
              .reverse()
              .map((b) => (
                <div key={b.id} className="border-t border-line py-2">
                  <p>
                    Day {b.day} · {b.kind} · {b.body}
                  </p>
                  {arc.beats.some((item) => item.parent_id === b.id) ? (
                    <p className="text-xs text-muted">
                      Withdraw linked records first. Check later days for dependencies.
                    </p>
                  ) : (
                    <form
                      className="flex flex-wrap gap-2 mt-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const reason = String(new FormData(e.currentTarget).get("reason") ?? "").trim();
                        if (!reason) return setCorrection("Give a reason for withdrawing this entry.");
                        setCorrection("");
                        start(async () => {
                          try {
                            const result = await withdrawBeat(target, b.id, reason);
                            if (result.error) return setCorrection(result.error);
                            reset();
                            setAudit(null);
                            setArc({ ...arc, beats: arc.beats.filter((item) => item.id !== b.id) });
                            setCorrection("Record withdrawn. The next take will use the corrected history.");
                          } catch {
                            setCorrection("Could not confirm withdrawal. Reopen the room to check history.");
                          }
                        });
                      }}
                    >
                      <input
                        name="reason"
                        required
                        disabled={editing}
                        maxLength={600}
                        className="field min-w-0 flex-1"
                        placeholder="Reason for withdrawal"
                        aria-label={"Reason to withdraw " + b.body}
                      />
                      <button type="submit" className="btn" disabled={editing}>
                        Withdraw record
                      </button>
                    </form>
                  )}
                </div>
              ))}
            <p role="status">{busy ? "Working…" : correction}</p>
            <button
              type="button"
              className="btn mt-2"
              onClick={() => {
                if (audit) return setAudit(null);
                start(async () => {
                  try {
                    setAudit(await withdrawalHistory(target));
                  } catch {
                    setCorrection("Could not load withdrawal history.");
                  }
                });
              }}
            >
              {audit ? "Hide withdrawals" : "View withdrawals"}
            </button>
            {audit?.length === 0 && <p>No withdrawals.</p>}
            {audit?.map((b) => (
              <div key={b.id} className="mt-2 text-muted">
                <p>
                  Day {b.day} · {b.kind} · {b.body}
                </p>
                <p>
                  Withdrawn {new Date(b.withdrawn_at).toLocaleString()} · {b.withdrawal_reason}
                </p>
              </div>
            ))}
          </details>
        )}
        <p className="text-xs text-muted">
          Initial audience view · Manual notes only. Screen order and accidental reveals are unchecked.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {(["Character", "Audience"] as const).map((side) => (
            <div key={side}>
              <h4 className="eyebrow">{side}</h4>
              {[
                ...arc.beats.filter((b) => b.kind === (side === "Audience" ? "Audience" : "Revelation")),
                ...(side === "Character" ? arc.knowledge : []),
              ]
                .filter((b) => b.day <= day)
                .sort((a, b) => b.day - a.day)
                .slice(0, 3)
                .map((b, i) => (
                  <p key={i}>
                    D{b.day} · {b.body}
                  </p>
                ))
                .concat(
                  <p key="foot" className="text-muted text-xs">
                    Latest dated entries
                  </p>,
                )}
            </div>
          ))}
        </div>
      </div>
      {ready && (
        <SceneSeeds
          key={day + ":" + arc.beats.map((b) => b.id).join(",")}
          project={project}
          character={character}
          name={name}
          arc={arc}
          day={day}
          disabled={editing}
          onCue={(text, record) => {
            reset();
            compareTake.current = record;
            setMode("Rehearsal");
            setQuestion(text);
            cueBox.current?.focus();
          }}
        />
      )}
      <div className="flex flex-wrap gap-2">
        {modes.map((m) => (
          <button
            key={m}
            disabled={editing}
            aria-pressed={mode === m}
            className={mode === m ? "btn-primary" : "btn"}
            onClick={() => {
              if (m !== mode) {
                reset();
                setMode(m);
              }
            }}
          >
            {m}
          </button>
        ))}
      </div>
      <p className="text-xs text-muted">
        Improvisation only · Studio logs each turn. One Claude call per prompt, with up to four prior exchanges.
        Save profile edits before asking.
      </p>
      {ready ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask();
          }}
          className="space-y-2"
        >
          <textarea
            className="field w-full"
            ref={cueBox}
            aria-label={mode + " prompt"}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={hints[mode]}
            maxLength={1500}
          />
          <div className="flex gap-2">
            <button className="btn-primary" disabled={editing}>
              {question.trim() ? "Send cue" : "Try example"}
            </button>
            {!!turns.length && (
              <button type="button" className="btn" disabled={editing} onClick={reset}>
                New take
              </button>
            )}
          </div>
        </form>
      ) : (
        <p>Set up the writing model to rehearse.</p>
      )}
      <p role="status">{busy ? "Working…" : notice}</p>
      {editing && (
        <form
          className="space-y-2 border border-line bg-panel-2 p-4"
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            const str = (key: string) => String(data.get(key) ?? "").trim();
            start(async () => {
              try {
                const result = await recordBeat(
                  target,
                  {
                    kind,
                    day,
                    body,
                    parent_id: parent || null,
                    details: {
                      ...(weight ? { weight: Number(str("weight")) } : {}),
                      private: str("private"),
                      need: str("need"),
                      reason: str("reason"),
                    },
                  },
                  source,
                );
                if (result.error) {
                  setNotice(result.error);
                  return;
                }
                reset();
                setNotice("Approved for day " + day + ". A fresh take will use the updated record.");
                try {
                  setArc(await openRoom(target));
                } catch {
                  setNotice("Saved. Reopen the room to refresh history.");
                }
              } catch {
                setNotice("Could not confirm the save. Reopen to check history.");
              }
            });
          }}
        >
          <h4>Director review · Day {day}</h4>
          <select
            className="field"
            aria-label="Record as"
            value={kind}
            onChange={(e) => {
              setKind(e.target.value as Kind);
              setParent("");
            }}
          >
            {kinds
              .filter((k) => !source || k !== "Commitment")
              .map((k) => (
                <option key={k}>{k}</option>
              ))}
          </select>
          <p>{effects[kind]}</p>
          {source && turns.find((t) => t.run === source)?.tension && (
            <p className="text-warn">{turns.find((t) => t.run === source)?.tension}</p>
          )}
          <textarea
            className="field w-full"
            autoFocus
            aria-label="Approved wording"
            value={body}
            required
            maxLength={1500}
            onChange={(e) => setBody(e.target.value)}
          />
          {["Transformation", "Stake", "Exception"].includes(kind) && (
            <select
              className="field w-full"
              aria-label="Linked commitment"
              required={kind !== "Exception"}
              value={parent}
              onChange={(e) => setParent(e.target.value)}
            >
              <option value="">Choose a commitment</option>
              {values.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.body}
                </option>
              ))}
            </select>
          )}
          {weight && (
            <label className="block">
              {kind === "Stake" ? "Desirability (−100 to 100)" : "Priority (0 to 100)"}{" "}
              <input
                key={kind}
                required
                type="number"
                className="field"
                name="weight"
                min={kind === "Stake" ? -100 : 0}
                max={100}
              />
            </label>
          )}
          {weight && kind !== "Stake" && (
            <>
              <input
                className="field w-full"
                name="private"
                maxLength={600}
                placeholder="Private wording (optional)"
                aria-label="Private wording"
              />
              <input
                className="field w-full"
                name="need"
                maxLength={600}
                placeholder="Underlying need · excluded from model prompts"
                aria-label="Underlying need"
              />
            </>
          )}
          <input
            className="field w-full"
            name="reason"
            maxLength={600}
            placeholder="Reason or context"
            aria-label="Context"
          />
          <p className="text-xs text-muted">
            Approval adds a dated room record and clears this take. New scene proposals can use it when their dates
            map to story days. Existing pages stay unchanged.
          </p>
          <button className="btn-primary" disabled={!body.trim()}>
            Approve {kind.toLowerCase()}
          </button>{" "}
          <button type="button" className="btn" onClick={() => setEditing(false)}>
            Cancel
          </button>
        </form>
      )}
      {turns
        .slice()
        .reverse()
        .map((t, i) => (
          <article key={t.run} className="space-y-2 border-l-2 border-line pl-4">
            <p className="text-muted">{t.question}</p>
            <p className="eyebrow">
              {name} · {mode}
            </p>
            <p className="text-base whitespace-pre-wrap">{t.line}</p>
            {approve && mode === "Rehearsal" && i === 0 && !editing && citesPriority(t.support) && (
              <aside className="bg-accent-soft p-3">
                <p className="eyebrow">Director’s choice</p>
                <p>{takeQuestion(name, t.line)}</p>
              </aside>
            )}
            {t.tension && <p className="text-warn">Scene question · {t.tension}</p>}
            <details>
              <summary className="cursor-pointer">Why this line?</summary>
              <p className="text-muted">Model-selected references. Check any new claims before approval.</p>
              {t.support.map((s, i) => (
                <p key={i}>{s}</p>
              ))}
              <p>Possible invention · {t.invention || "None flagged"}</p>
            </details>
            {approve && mode !== "What if" && (
              <button className="btn" disabled={editing} onClick={() => draft(t)}>
                Review for history
              </button>
            )}
          </article>
        ))}
      <div className="space-y-2 border-t border-line pt-3">
        <h4 className="eyebrow">Commitments and stakes</h4>
        {values.length === 0 && <p>Which principle would {name} struggle to give up?</p>}
        {approve && (
          <details className="border border-line p-3 space-y-2">
            <summary className="cursor-pointer">Start from the confirmed profile</summary>
            <p>Rewrite a belief as a principle. Turn a desire or fear into a future under that principle.
              Review each draft before approving it for day {day}.</p>
            {(["beliefs", "desires", "fears"] as const).map(key => {
              const text = profile[key]?.trim();
              if (!text) return <p key={key} className="text-muted">No confirmed {key} yet.</p>;
              return (
                <div key={key} className="space-y-1">
                  <strong className="capitalize">{key}</strong>
                  <p className="whitespace-pre-wrap">{text}</p>
                  {text.length <= 1500 ? (
                    <button type="button" className="btn text-xs" disabled={editing}
                      onClick={() => fromProfile(text)}>
                      Draft commitment from {key}
                    </button>
                  ) : <p>Copy one idea into a dated record (up to 1,500 characters).</p>}
                </div>
              );
            })}
          </details>
        )}
        {approve && values.length > 0 && isTracked(arc.role) && (
          <p className="text-xs text-muted">
            {day === arc.today
              ? "Review suggested reactions for free. Save rules applies your edits next day. Revisit saved rules if a motivation changes."
              : "Return to the open day to draft reaction rules."}
          </p>
        )}
        {reactionIdeas(arc.beats, day).map(({ value: v, rule, stakes }) => {
          const canStage = approve && !editing && day === arc.today && isTracked(arc.role);
          return (
            <article key={v.id} className="border border-line p-3 space-y-2">
              <strong>Priority {v.details.weight} · {v.body}</strong>
              {v.details.private && <p>{v.details.private}</p>}
              {v.details.need && <p className="text-muted">Underlying need · {v.details.need}</p>}
              {canStage && <RuleDraft key={rule} text={rule} character={character} />}
              {stakes.map(({ stake, mixed, rule: suggestion }) => (
                <div className="pl-3 border-l border-line space-y-1" key={stake.id}>
                  <p>Day {stake.day} · {stake.body} ({stake.details.weight})</p>
                  {stake.details.reason && <p className="text-muted">{stake.details.reason}</p>}
                  {mixed ? (
                    <p className="text-warn">This future is both wanted and feared. What would {name} lose by getting it?</p>
                  ) : !suggestion ? (
                    <p className="text-muted">Neutral stake · no automatic direction.</p>
                  ) : canStage && <RuleDraft key={suggestion} text={suggestion} character={character} />}
                </div>
              ))}
              {approve && (
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn text-xs" disabled={editing}
                    onClick={() => fromProfile("", v.id)}>Add linked stake</button>
                  {(["desires", "fears"] as const).map(key => {
                    const text = profile[key]?.trim();
                    return text && text.length <= 1500 ? (
                      <button type="button" key={key} className="btn text-xs" disabled={editing}
                        onClick={() => fromProfile(text, v.id)}>Draft stake from {key}</button>
                    ) : null;
                  })}
                </div>
              )}
            </article>
          );
        })}
        {approve && (
          <button className="btn" disabled={editing} onClick={() => draft()}>
            Add dated record
          </button>
        )}
      </div>
    </fieldset>
  );
}
