"use client";

import { useState, useTransition } from "react";
import type { VoiceRevision } from "@/lib/characters/voiced-reading";
import { draftInVoice, savePerspective } from "@/app/projects/[projectId]/perspective-actions";
import { actions, type Concern, type Desk, type Target } from "@/lib/characters/concerns";
import type { Draft } from "@/lib/characters/perspective-drafts";
import { expectations, type Perspective } from "@/lib/characters/perspectives";

type Props = {
  target: Target;
  name: string;
  data: NonNullable<Desk["perspectives"]>;
  concern: Concern;
  day: number;
  editable: boolean;
  refresh: () => void;
};

function note(text: string) {
  return text.replace(/^\[(?:market|news):[a-f0-9:-]+\] /, "");
}

export function Perspectives({ target, name, data, concern, day, editable, refresh }: Props) {
  const [choice, choose] = useState("");
  const [busy, start] = useTransition();
  const [drafting, setDrafting] = useState(false);
  const [error, setError] = useState("");
  const sources = concern.history.slice().reverse();
  const byId = new Map(sources.map((e) => [e.id, e]));
  const rows = data.rows
    .filter(
      (r) =>
        r.project_id === target.project &&
        r.character_id === target.character &&
        r.day <= day &&
        (byId.get(r.source_id)?.day ?? Infinity) <= r.day,
    )
    .sort((a, b) => b.day - a.day || b.seq - a.seq);
  const active = new Set(rows.filter((r) => !r.withdrawn_at).map((r) => r.source_id));
  const source =
    sources.find((e) => e.id === choice) ??
    (editable && data.drafts?.some((d) => d.source === concern.last.id) ? concern.last : undefined) ??
    sources.find((e) => active.has(e.id)) ??
    concern.last;
  const versions = rows.filter((r) => r.source_id === source.id);
  const latest = versions.find((r) => !r.withdrawn_at);
  const draft = editable && !latest ? data.drafts?.find((d) => d.source === source.id) : undefined;
  const first = versions.find((r) => !r.previous_id && !r.withdrawn_at);
  const history = versions.filter((r) => r !== latest && r !== first);
  const partnerName = (id: string) => data.partners.find((p) => p.id === id)?.name;

  function reading(row: Perspective) {
    return (
      <div key={row.id} className="border-l pl-3 py-1">
        <p className="text-xs text-muted">
          Day {row.day} ·{" "}
          {row.withdrawn_at
            ? "Withdrawn"
            : row === latest
              ? "Current"
              : row === first
                ? "First interpretation"
                : "Earlier"}
          {row === latest && row.use_in_room && " · Room subtext enabled"}
        </p>
        <p>{row.interpretation}</p>
        {row.partner_id && (
          <p>
            {name} expects {partnerName(row.partner_id) ?? "an unavailable character"} to {row.expectation}.
          </p>
        )}
        {row.withdrawn_at && editable && <p>Correction · {row.withdrawal_reason}</p>}
      </div>
    );
  }

  function voice(draft: Draft, edit: (result: VoiceRevision) => void) {
    setError("");
    setDrafting(true);
    start(async () => {
      try {
        const result = await draftInVoice(target, day, draft);
        if (result.revision) edit(result.revision);
        else setError(result.error);
      } catch {
        setError("Studio couldn’t return the reading. Check the film’s AI budget before trying again.");
      } finally {
        setDrafting(false);
      }
    });
  }

  function save(change: Parameters<typeof savePerspective>[2]) {
    setError("");
    start(async () => {
      try {
        const problem = await savePerspective(target, day, change);
        if (problem) return setError(problem);
        choose(source.id);
        refresh();
      } catch {
        setError("Couldn’t confirm this change. Reload concerns and check the history before trying again.");
      }
    });
  }

  return (
    <details className="min-w-0">
      <summary className="cursor-pointer text-accent">
        How {name} remembers this{active.size ? " (" + active.size + ")" : ""}
      </summary>
      <fieldset className="grid min-w-0 gap-3 py-2" disabled={busy}>
        {sources.length > 1 && (
          <label>
            Original entry
            <select
              className="field"
              value={source.id}
              onChange={(event) => {
                choose(event.target.value);
                setError("");
              }}
            >
              {sources.map((s) => (
                <option key={s.id} value={s.id}>
                  Day {s.day} · {actions[s.action]} · {note(s.note).slice(0, 55)}
                  {active.has(s.id) ? " · Saved" : ""}
                </option>
              ))}
            </select>
          </label>
        )}
        <div>
          <p className="text-xs text-muted">
            Original · Day {source.day} · {actions[source.action]}
          </p>
          <p>{note(source.note)}</p>
        </div>
        {first && first !== latest && reading(first)}
        {latest
          ? reading(latest)
          : !draft && <p className="text-muted">No interpretation through day {day}.</p>}
        {history.length > 0 && (
          <details key={source.id}>
            <summary className="cursor-pointer">Earlier versions and corrections ({history.length})</summary>
            {history.map(reading)}
          </details>
        )}
        {editable && (
          <Editor
            key={[day, source.id, latest?.id, draft?.view, draft?.partner].join(":")}
            draft={draft}
            name={name}
            day={day}
            source={source.id}
            latest={latest}
            partners={data.partners}
            save={save}
            voice={voice}
          />
        )}
        {busy && <p role="status">{drafting ? "Drafting in character…" : "Saving…"}</p>}
        {error && <p role="alert">{error}</p>}
      </fieldset>
    </details>
  );
}

type EditorProps = Pick<Props, "name" | "day"> & {
  source: string;
  latest?: Perspective;
  draft?: Draft;
  partners: Props["data"]["partners"];
  voice: (draft: Draft, edit: (result: VoiceRevision) => void) => void;
  save: (change: Parameters<typeof savePerspective>[2]) => void;
};

function Editor({ source, latest, draft, name, day, partners, save, voice }: EditorProps) {
  const initial = latest?.partner_id ?? draft?.partner ?? "";
  const [voiced, setVoiced] = useState<VoiceRevision>();
  const [partner, setPartner] = useState(initial);
  const [dismissed, dismiss] = useState(false);
  const [mode, setMode] = useState<"record" | "withdraw" | null>(null);
  const unavailable = partner && !partners.some((p) => p.id === partner);
  if (!mode && draft) {
    if (dismissed)
      return (
        <button type="button" className="btn w-fit" onClick={() => dismiss(false)}>
          Show draft again
        </button>
      );
    return (
      <div className="grid gap-2 rounded-lg bg-panel-2 p-3">
        <p className="text-xs text-muted">Studio draft · Day {day} · Private and unsaved</p>
        <p>{draft.interpretation}</p>
        {draft.partner && (
          <p>
            {name} might expect {partners.find((p) => p.id === draft.partner)?.name} to {draft.expectation}.
          </p>
        )}
        <details className="text-xs text-muted">
          <summary className="cursor-pointer">Why this reading?</summary>
          <p className="mt-1">
            Studio uses the latest approved change and what would settle this concern.
            {draft.partner && (
              <>
                {" "}
                This concern names one person. From {name}’s Day {draft.viewDay} view,
                {draft.expectation === "hold back"
                  ? " low trust suggests caution."
                  : " they may assume the other person shares their approach."}
              </>
            )}
          </p>
        </details>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn" onClick={() => save({ action: "keep", draft })}>
            Keep privately
          </button>
          <button type="button" className="btn" onClick={() => setMode("record")}>
            Revise draft
          </button>
          <button
            type="button"
            className="btn"
            onClick={() =>
              voice(draft, (result) => {
                setVoiced(result);
                setPartner(result.expectation ? initial : "");
                setMode("record");
              })
            }
          >
            Draft in {name}’s voice · 1 AI call
          </button>
          <button type="button" className="btn" onClick={() => dismiss(true)}>
            Leave open
          </button>
        </div>
        <p className="text-xs text-muted">
          An in-character draft sends the concern, voice, any commitments, linked stake and relevant
          relationship ratings to the film’s AI model for a private edit. Without a commitment, Studio uses
          the linked stake or what would settle this concern. Leaving it open saves no reading. A saved
          reading can shape the 30-day rehearsal.
        </p>
      </div>
    );
  }
  if (!mode)
    return (
      <div className="flex flex-wrap gap-2">
        {!unavailable && (
          <button type="button" className="btn" onClick={() => setMode("record")}>
            {latest ? "Revise interpretation" : "Add interpretation"}
          </button>
        )}
        {latest && (
          <button type="button" className="btn" onClick={() => setMode("withdraw")}>
            Withdraw latest
          </button>
        )}
      </div>
    );
  const withdraw = mode === "withdraw";
  return (
    <form
      className="grid min-w-0 gap-3 rounded-lg bg-panel-2 p-3"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const text = (key: string) => String(data.get(key) ?? "").trim();
        if (withdraw && latest) return save({ action: "withdraw", entry: latest.id, reason: text("reason") });
        save({
          action: "record",
          source,
          previous: latest?.id ?? null,
          interpretation: text("interpretation"),
          partner: partner || null,
          expectation: text("expectation") || null,
          share: data.has("share"),
          ...(voiced && draft && { voiced: { draft, stamp: voiced.stamp } }),
        });
      }}
    >
      {withdraw ? (
        <>
          <p>Removes this version from every story day. Any earlier version and its room setting return.</p>
          <label>
            Reason for correction
            <textarea className="field" name="reason" required maxLength={500} />
          </label>
        </>
      ) : (
        <>
          {voiced && (
            <div role="status">
              <p className="text-sm">AI draft · Check the interpretation and any prediction before saving.</p>
              <details className="text-xs text-muted">
                <summary className="cursor-pointer">Which source shaped this?</summary>
                <p>
                  {voiced.citation.kind} · Day {voiced.citation.day} · {voiced.citation.wording}
                </p>
              </details>
            </div>
          )}
          <label>
            What does this mean to {name} now?
            <textarea
              className="field"
              name="interpretation"
              required
              maxLength={500}
              defaultValue={voiced?.interpretation ?? latest?.interpretation ?? draft?.interpretation}
            />
          </label>
          {!latest && partners.length > 0 && (
            <label>
              Predict someone’s next move (optional)
              <select className="field" value={partner} onChange={(event) => setPartner(event.target.value)}>
                <option value="">No prediction</option>
                {partners.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {partner && (
            <div className="grid gap-1">
              <label>
                {name} expects {partners.find((p) => p.id === partner)?.name} to
                <select
                  key={partner}
                  className="field"
                  name="expectation"
                  required
                  defaultValue={
                    latest?.expectation ??
                    (partner === draft?.partner ? (voiced ? voiced.expectation : draft.expectation) : "") ??
                    ""
                  }
                >
                  <option value="">Choose an action</option>
                  {expectations.map((action) => (
                    <option key={action} value={action}>
                      {action}
                    </option>
                  ))}
                </select>
              </label>
              <p className="text-xs text-muted">
                When both characters are tracked, the 30-day rehearsal uses the latest prediction from an
                active concern at their first encounter.
              </p>
            </div>
          )}
          <label>
            <input type="checkbox" name="share" /> Use this version as subtext in director room exercises.
            <span className="block text-xs text-muted">
              Separate from the concern setting. The model gets the day, interpretation and any prediction
              with the partner’s name. The original note stays private. Logged lines may imply this reading.
              Saving a revision replaces the previous permission, even for past-day takes.
            </span>
          </label>
        </>
      )}
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary" type="submit">
          {withdraw ? "Approve withdrawal" : latest ? "Save revision" : "Save interpretation"} · Day {day}
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => {
            setVoiced(undefined);
            setPartner(initial);
            setMode(null);
          }}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
