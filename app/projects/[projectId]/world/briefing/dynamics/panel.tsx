"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { direction, type Beat, type Choice, type Review } from "@/lib/characters/dynamics";
import { stressLabel, happinessLabel } from "@/lib/sim/rules";
import { reviewBeat } from "./actions";

function Outcome({ beat: b }: { beat: Beat }) {
  const cue = direction(b);
  return (
    <section className="panel grid gap-4 p-5" aria-live="polite">
      <div className="grid grid-cols-2 gap-3">
        {(
          [
            ["Stress", b.stress, b.ds, stressLabel],
            ["Happiness", b.happiness, b.dh, happinessLabel],
          ] as const
        ).map(([name, start, change, label]) => (
          <div key={name}>
            <p className="eyebrow">{name}</p>
            <p className="display text-3xl tabular-nums">
              {start} → {start + change}
            </p>
            <p className="text-sm text-muted">{label(start + change)}</p>
          </div>
        ))}
      </div>
      {b.source ? (
        <div>
          <strong>{"trust" in b.source ? "Trusted exchange" : "Reaction"}</strong> · {b.source.label}
          {"trust" in b.source && (
            <p>
              Trust {b.source.trust}/100 · Opening stress {b.source.opening} · {b.source.reason}
            </p>
          )}
        </div>
      ) : !b.busy && b.day > 1 ? (
        <p>
          Recover {b.rate}% toward stress {Math.min(100, b.baseStress + b.burden)} and happiness{" "}
          {b.baseHappiness}. Each step rounds away from zero.
        </p>
      ) : null}
      <div className="grid gap-1 border-t border-line pt-3">
        <p className="eyebrow text-accent">
          Rehearsal · {cue.label} · Threshold {b.threshold}
        </p>
        {cue.voice && <p>{cue.voice}</p>}
        <p>{cue.action}</p>
      </div>
    </section>
  );
}

export function Panel({ project, initial }: { project: string; initial: Review }) {
  const router = useRouter();
  const [review, setReview] = useState(initial);
  const b = "saved" in review ? review.saved : review.preview;
  const [choice, setChoice] = useState<Choice>({ mode: "quiet", rate: b.rate, threshold: b.threshold });
  const [fresh, setFresh] = useState(true);
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();
  function edit(next: Partial<Choice>) {
    setChoice({ ...choice, ...next });
    if ("mode" in next || "id" in next) setNote("");
    setFresh(false);
    setMessage("");
  }
  function submit(action: "preview" | "approve" | "withdraw") {
    start(async () => {
      const request =
        action === "withdraw" && "saved" in review ? { mode: "withdraw" as const, id: review.id } : choice;
      const result = await reviewBeat(
        project,
        b.character,
        b.day,
        request,
        action === "approve" ? b : null,
        note.trim(),
      ).catch(() => null);
      if (!result) {
        setFresh(false);
        setMessage("Couldn’t confirm this response. Reload to check the open day and latest evidence.");
        return;
      }
      if ("withdrawn" in result) {
        setMessage("Withdrawn. Refreshing…");
        router.refresh();
        return;
      }
      setReview(result);
      setFresh(true);
      setMessage("");
    });
  }
  const ready =
    choice.mode === "quiet" ||
    (!!choice.id && (choice.mode === "contact" || !!choice.stress || !!choice.happiness));
  return (
    <>
      <header>
        <h2 className="display text-3xl">{b.name}</h2>
        <p className="text-sm text-muted">
          Personal baseline · Stress {b.baseStress} · Happiness {b.baseHappiness}
        </p>
      </header>
      {"saved" in review ? (
        <>
          <p className="eyebrow">Approved for day {b.day}</p>
          <Outcome beat={b} />
          <p>{review.note}</p>
          <details>
            <summary className="cursor-pointer">Correct this beat</summary>
            <p className="my-3">
              Remove this change from the open day and retain the private approval record. Other changes stay
              in place.
            </p>
            <button className="btn" disabled={pending} onClick={() => submit("withdraw")}>
              Withdraw this beat
            </button>
          </details>
        </>
      ) : b.busy ? (
        <>
          <p>
            Already scored today or outside the display range. Check the state history before adding more
            pressure.
          </p>
          <Outcome beat={b} />
        </>
      ) : (
        <>
          <fieldset disabled={pending} className="panel grid gap-4 p-5">
            <label className="grid gap-1">
              Response
              <select
                className="field"
                value={choice.mode}
                onChange={(e) =>
                  edit({ mode: e.target.value as Choice["mode"], id: undefined, stress: 0, happiness: 0 })
                }
              >
                <option value="quiet">Quiet day</option>
                <option value="trigger" disabled={!review.rules.length}>
                  Reaction to a rule ({review.rules.length})
                </option>
                <option value="contact" disabled={!review.contacts.length}>
                  Trusted exchange ({review.contacts.length})
                </option>
              </select>
            </label>
            {choice.mode === "quiet" ? (
              <div className="grid gap-2 text-sm">
                {b.day === 1 && <p>Recovery starts on day 2. Choose a reaction for an opening-day change.</p>}
                <p>
                  The two strongest unresolved fears raise the stress target by {b.burden} points, up to 12.
                </p>
                {b.fears.map((f) => (
                  <p key={f.id}>
                    {f.title} · {f.level}/100
                  </p>
                ))}
              </div>
            ) : choice.mode === "trigger" ? (
              <>
                <label className="grid gap-1">
                  Which rule fits today?
                  <select
                    className="field"
                    value={choice.id ?? ""}
                    onChange={(e) => {
                      const r = review.rules.find((r) => r.id === e.target.value);
                      edit({ id: r?.id, stress: r?.stress ?? 0, happiness: r?.happiness ?? 0 });
                    }}
                  >
                    <option value="">Choose a rule</option>
                    {review.rules.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </label>
                <p>{review.rules.find((r) => r.id === choice.id)?.label}</p>
                <p className="text-sm text-muted">
                  Choose the effect for this occasion only. At least one score must change. The original rule
                  stays intact.
                </p>
                <div className="grid grid-cols-2 gap-3">
                  {(["stress", "happiness"] as const).map((axis) => (
                    <label key={axis} className="grid gap-1 capitalize">
                      {axis}
                      <select
                        className="field"
                        value={choice[axis] ?? 0}
                        onChange={(e) => edit({ [axis]: Number(e.target.value) })}
                      >
                        {[-2, -1, 0, 1, 2].map((n) => (
                          <option key={n} value={n}>
                            {n > 0 ? "+" : ""}
                            {n * 7}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
              </>
            ) : (
              <label className="grid gap-1">
                Whose stress rubs off?
                <select
                  className="field"
                  value={choice.id ?? ""}
                  onChange={(e) => edit({ id: e.target.value })}
                >
                  <option value="">Choose a partner</option>
                  {review.contacts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label} · Trust {c.trust} · Opening stress {c.opening}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <p className="text-sm text-muted">
              Exchanges require an approved relationship entry today, trust of 50 or more and no prior
              transfer. Stress moves up to 10 points toward the partner’s opening score.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-2">
                Quiet-day recovery · {choice.rate}%
                <input
                  type="range"
                  min={0}
                  max={50}
                  value={choice.rate}
                  onChange={(e) => edit({ rate: Number(e.target.value) })}
                />
              </label>
              <label className="grid gap-2">
                Breaking point · {choice.threshold}
                <input
                  type="range"
                  min={20}
                  max={100}
                  value={choice.threshold}
                  onChange={(e) => edit({ threshold: Number(e.target.value) })}
                />
              </label>
            </div>
            <p className="text-sm text-muted">
              Both settings carry forward on approval. The breaking point guides rehearsal only.
            </p>
            {!fresh && (
              <button className="btn btn-primary" disabled={!ready} onClick={() => submit("preview")}>
                Preview response
              </button>
            )}
          </fieldset>
          {fresh && (
            <>
              <Outcome beat={b} />
              {b.ds || b.dh ? (
                <fieldset disabled={pending} className="grid gap-3">
                  <label className="grid gap-1">
                    Why does this happen today?{" "}
                    <textarea
                      className="field"
                      maxLength={400}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                    />
                  </label>
                  <p className="text-sm text-muted">
                    Only the score change and a generic credit enter the shared history. Keep this response
                    out of later event scores. You can withdraw until the day closes.
                  </p>
                  <button
                    className="btn btn-primary"
                    disabled={!note.trim()}
                    onClick={() => submit("approve")}
                  >
                    Approve for {b.name} · Day {b.day}
                  </button>
                </fieldset>
              ) : (
                <p>No movement to approve.</p>
              )}
            </>
          )}
        </>
      )}
      {pending && <p role="status">Checking the open day…</p>}
      {message && <p role="alert">{message}</p>}
    </>
  );
}
