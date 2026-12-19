"use client";
import { citesPriority, takeQuestion } from "@/lib/rehearsal/take-choices";
import { Motivations } from "./motivations";
import { automatic, type Positions } from "@/lib/characters/motivations";
import { WorldCues } from "./world-cues";
import { useState, useTransition } from "react";
import { approveView, facePartner, openPair } from "@/app/projects/[projectId]/room-actions";
import {
  dimensions,
  proposal,
  viewAt,
  type Ratings,
  type Person,
  type Exchange,
  type Relationship,
} from "@/lib/characters/relationships";
import { isTracked } from "@/lib/sim/rules";
type Props = {
  initial?: { cue: string; first: string; second: string };
  project: string;
  people: Person[];
  approve: boolean;
  ready: boolean;
};
const signed = (n: number) => (n > 0 ? "+" + n : String(n));
export function Relationships(p: Props) {
  const [left, setLeft] = useState(p.initial?.first ?? ""),
    [right, setRight] = useState(p.initial?.second ?? "");
  const [data, setData] = useState<{ today: number; rows: Relationship[] }>();
  const [busy, start] = useTransition(),
    [error, setError] = useState("");
  const a = p.people.find((c) => c.id === left),
    b = p.people.find((c) => c.id === right);
  if (p.people.length < 2) return null;
  return (
    <details open className="panel p-5 space-y-4">
      <summary className="cursor-pointer text-lg font-medium">
        Relationships · Rehearse a confrontation
      </summary>
      <p className="text-sm text-muted">
        Choose two people. Each has a separate view of the other. The first person opens the scene.
      </p>
      {p.initial && (
        <p className="bg-accent-soft p-3 text-sm">
          Observatory · Hypothetical exercise. Open the pair to review this shared cue before improvising.{" "}
          {p.initial.cue}
        </p>
      )}
      <fieldset className="flex items-end gap-3 flex-wrap" disabled={busy}>
        {["First speaker", "Scene partner"].map((label, i) => (
          <label className="text-xs text-muted flex-1 min-w-40" key={label}>
            {label}
            <select
              className="field w-full mt-1"
              value={i ? right : left}
              onChange={(e) => {
                setData(undefined);
                setError("");
                (i ? setRight : setLeft)(e.target.value);
              }}
            >
              <option value="">Choose a character</option>
              {p.people.map((c) => (
                <option key={c.id} value={c.id} disabled={c.id === (i ? left : right)}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        ))}
        <button
          className="btn"
          disabled={!a || !b || left === right}
          onClick={() =>
            start(async () => {
              setError("");
              setData(undefined);
              try {
                setData(await openPair({ project: p.project, speaker: left, partner: right }));
              } catch {
                setError("Cannot open this pair. Check access and the relationship migration.");
              }
            })
          }
        >
          {data ? "Reload pair" : busy ? "Loading…" : "Open pair"}
        </button>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      {a && b && data && (
        <PairRoom
          key={left + right}
          {...p}
          a={a}
          b={b}
          data={data}
          setData={setData}
          pending={busy}
          start={start}
        />
      )}
    </details>
  );
}
type PairProps = Props & {
  a: Person;
  b: Person;
  data: { today: number; rows: Relationship[] };
  setData: (d: PairProps["data"]) => void;
  pending: boolean;
  start: ReturnType<typeof useTransition>[1];
};
function PairRoom({ initial, project, a, b, approve, ready, data, setData, pending, start }: PairProps) {
  const [day, setDay] = useState(data.today),
    [premise, setPremise] = useState(initial?.cue ?? "");
  const [lines, setLines] = useState<Exchange[]>([]),
    [status, setStatus] = useState("");
  const [takeNumber, newTake] = useState(0);
  const [focus, setFocus] = useState<Positions>(automatic);
  const [review, setReview] = useState<{ who: string; take?: Exchange }>();
  const next = lines.length % 2 ? b : a,
    other = next === a ? b : a;
  const pair = { project, speaker: next.id, partner: other.id };
  const rows = data.rows.filter((r) => r.day <= day);
  function say() {
    setStatus("");
    start(async () => {
      try {
        const result = await facePartner(
          pair,
          day,
          premise,
          lines.slice(-6).map((l) => l.run),
          next === a ? focus.a : focus.b,
        );
        if ("error" in result) return setStatus(result.error);
        setLines([...lines, result.output]);
      } catch {
        setStatus("Could not finish this turn. Check the connection or reload the pair.");
      }
    });
  }
  return (
    <fieldset id="pair-controls" className="space-y-4 mt-4 min-w-0 text-sm" disabled={pending}>
      <label className="block">
        Story day {day} of {data.today}
        {data.today > 1 && premise && " · Changing day clears the cue and take."}
        <input
          className="w-full"
          aria-label="Relationship day"
          type="range"
          min={1}
          max={data.today}
          value={day}
          disabled={!!review || data.today === 1}
          onChange={(e) => {
            setDay(+e.target.value);
            setPremise("");
            setLines([]);
            setFocus(automatic);
            newTake((n) => n + 1);
            setStatus("");
          }}
        />
      </label>
      <div className="grid gap-3 md:grid-cols-2">
        {[a, b].map((who) => {
          const toward = who === a ? b : a;
          const view = viewAt(rows, who.id, toward.id, day);
          const latest = viewAt(data.rows, who.id, toward.id, data.today);
          const editing = review?.who === who.id;
          const take = editing ? review?.take : undefined;
          const initial = view && take ? proposal(view, take.change) : view;
          return (
            <section className="border border-line bg-panel-2 p-4 space-y-3 min-w-0" key={who.id}>
              <h3 className="font-medium text-base">
                {who.name} → {toward.name}
              </h3>
              {view ? (
                <>
                  {dimensions.map((key) => (
                    <div className="grid grid-cols-[6rem_1fr_2rem] items-center gap-2" key={key}>
                      <span className="capitalize">{key}</span>
                      <div className="h-1 bg-line">
                        <div className="bg-accent h-full" style={{ width: view[key] + "%" }} />
                      </div>
                      <span className="font-mono text-right">{view[key]}</span>
                    </div>
                  ))}
                  <p className="text-muted">
                    Day {view.day} · {view.reason}
                  </p>
                </>
              ) : (
                <p className="text-muted">
                  No scores recorded. Rehearse with the saved profile or set a starting view.
                </p>
              )}
              {approve &&
                !review &&
                (!(latest && latest.day > day) ? (
                  <button
                    className="btn"
                    onClick={() => {
                      setStatus("");
                      setReview({ who: who.id });
                    }}
                  >
                    {view ? "Record a change" : "Set starting view"}
                  </button>
                ) : (
                  <p>Later scores exist. Review changes on day {latest.day} or later.</p>
                ))}
              {editing && (
                <form
                  className="space-y-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const form = new FormData(e.currentTarget);
                    const ratings = Object.fromEntries(
                      dimensions.map((k) => [k, Number(form.get(k))]),
                    ) as Ratings;
                    const note = String(form.get("reason") ?? "").trim();
                    if (!note) return setStatus("Give a reason before approving.");
                    start(async () => {
                      try {
                        const res = await approveView(
                          { project, speaker: who.id, partner: toward.id },
                          day,
                          ratings,
                          note,
                          view?.id ?? null,
                          take?.run ?? null,
                          Number(form.get("stress") ?? 0),
                        );
                        if (res.error) return setStatus(res.error);
                        setReview(undefined);
                        setLines([]);
                        setFocus(automatic);
                        newTake((n) => n + 1);
                        setStatus("Approved for " + who.name + " only. A new take will use this history.");
                        try {
                          setData(await openPair(pair));
                        } catch {
                          setStatus("Saved. Reload the pair before continuing.");
                        }
                      } catch {
                        setStatus("Could not confirm approval. Reload the pair before retrying.");
                      }
                    });
                  }}
                >
                  <p className="text-xs text-muted">
                    0 = none · 100 = strongest. Only this direction changes. Approval records a dated entry
                    and clears the take. To correct scores, record a new entry. Only a manual director
                    adjustment can reverse an approved stress change.
                  </p>
                  {dimensions.map((k) => (
                    <label key={k} className="flex justify-between items-center capitalize">
                      {k}
                      <input
                        className="field w-24"
                        type="number"
                        name={k}
                        min={0}
                        max={100}
                        required
                        defaultValue={initial?.[k]}
                      />
                    </label>
                  ))}
                  {take && day === data.today && isTracked(who.role) && (
                    <label className="block text-xs text-muted">
                      Also change {who.name}’s stress by −10 to +10. Suggested {signed(take.stress)}. Leave at
                      0 to keep current stress. A stress change blocks another emotional beat today and
                      prevents withdrawal of an approved beat.
                      <input
                        type="number"
                        className="field w-full"
                        min={-10}
                        max={10}
                        defaultValue={0}
                        name="stress"
                        required
                      />
                    </label>
                  )}
                  <textarea
                    className="field w-full"
                    placeholder="What happened between them?"
                    aria-label="Reason"
                    required
                    name="reason"
                    maxLength={450}
                    defaultValue={take?.reason}
                  />
                  <button className="btn-primary">Approve {who.name}’s view</button>{" "}
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      setReview(undefined);
                      setStatus("");
                    }}
                  >
                    Cancel
                  </button>
                </form>
              )}
            </section>
          );
        })}
      </div>
      <p aria-live="polite">{pending ? "Working…" : status}</p>
      <details>
        <summary className="cursor-pointer">
          Relationship history through day {day} · {rows.length} entries
        </summary>
        <ol className="space-y-2 mt-2">
          {rows
            .slice()
            .reverse()
            .map((r) => (
              <li key={r.id} className="border-t border-line py-2">
                <strong>
                  Day {r.day} · {r.speaker === a.id ? a.name : b.name} →{" "}
                  {r.speaker === a.id ? b.name : a.name}
                </strong>{" "}
                · {r.reason}
                <p className="text-xs text-muted">
                  {dimensions.map((k) => k + " " + r[k]).join(" · ")} · Stress change {signed(r.stress_delta)}
                </p>
              </li>
            ))}
        </ol>
      </details>
      {ready && (
        <div className="border-t border-line pt-3 space-y-3">
          <h4 className="eyebrow">Confrontation · Improvisation</h4>
          <p className="text-xs text-muted">
            One Claude call per turn. Both characters hear the shared cue and up to six visible lines. Private
            briefs stay separate. Changing the pair or day clears the take. Runs remain logged.
          </p>
          {!lines.length && !review && (
            <WorldCues
              key={day}
              project={project}
              a={a}
              b={b}
              day={day}
              rows={rows}
              premise={premise}
              onUseCue={setPremise}
            />
          )}
          <textarea
            className="field w-full"
            aria-label="Shared scene cue"
            placeholder="What can both characters see or hear?"
            disabled={!!lines.length || !!review}
            maxLength={800}
            value={premise}
            onChange={(e) => setPremise(e.target.value)}
          />
          <fieldset disabled={!!review || !!lines.length}>
            <Motivations
              key={takeNumber}
              pair={{ project, speaker: a.id, partner: b.id }}
              day={day}
              a={a}
              b={b}
              premise={premise}
              focus={focus}
              onFocus={setFocus}
              start={start}
              onCue={setPremise}
            />
          </fieldset>
          {lines.map((t, i) => {
            const who = t.speaker === a.id ? a : b;
            const view = viewAt(data.rows, t.speaker, t.partner, data.today);
            return (
              <article className="border-l-2 border-line pl-4 space-y-1" key={t.run}>
                <p className="eyebrow">{who.name}</p>
                <p className="whitespace-pre-wrap">{t.line}</p>
                {approve && t.responding && i === lines.length - 1 && !review && citesPriority(t.support) && (
                  <aside className="bg-accent-soft p-3 break-words">
                    <p className="eyebrow">Director’s choice</p>
                    <p>{takeQuestion(who.name, t.line, next.name)}</p>
                  </aside>
                )}
                <details>
                  <summary className="cursor-pointer text-xs text-muted">
                    Performance references{t.responding ? " and proposed changes" : ""}
                  </summary>
                  {t.support.map((s, j) => (
                    <p className="text-xs mt-2" key={j}>
                      {s}
                    </p>
                  ))}
                  {t.responding && (
                    <>
                      <p>{t.reason}</p>
                      <p>{dimensions.map((k) => k + " " + signed(t.change[k])).join(" · ")}</p>
                      {approve &&
                        view &&
                        view.day <= day &&
                        view.id === t.previous &&
                        !review &&
                        i === lines.length - 1 && (
                          <button
                            className="btn"
                            onClick={() => {
                              setStatus("");
                              setReview({ who: t.speaker, take: t });
                              document.getElementById("pair-controls")?.scrollIntoView();
                            }}
                          >
                            Review {who.name}’s change
                          </button>
                        )}
                      {!view && <p>Record a starting view before applying suggestions to a new take.</p>}
                    </>
                  )}
                </details>
              </article>
            );
          })}
          <button className="btn-primary" disabled={!!review || !premise.trim()} onClick={say}>
            Let {next.name} speak
          </button>
          {lines.length > 0 && (
            <button
              className="btn ml-2"
              disabled={!!review}
              onClick={() => {
                setLines([]);
                setFocus(automatic);
                newTake((n) => n + 1);
                setStatus("");
              }}
            >
              New take
            </button>
          )}
        </div>
      )}
    </fieldset>
  );
}
