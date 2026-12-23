"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import {
  behaviorOptions, checkFrame, outlookOptions, pairingProblem, sourceProblem, suggestFrame,
  type FrameInput, type FramePerson, type FrameVersion,
} from "@/lib/characters/frame-review";
import { lenses, knowledgeText } from "@/lib/characters/rule-review";
import type { FrameFacts, FrameKind, FrameRow, FrameSide } from "@/lib/rehearsal/frames";
import { saveFrame } from "./actions";

type Props = {
  project: string; kind: FrameKind; people: FramePerson[];
  latest?: FrameVersion; approved?: FrameRow; counterpart?: FrameRow;
};

function PairPicker({ project, kind, people, latest, counterpart, begin }: Props & { begin: (draft: FrameInput) => void }) {
  const [central, setCentral] = useState(latest?.hub_id ?? "");
  const [partner, setPartner] = useState(latest?.other_id ?? "");
  const [root, setRoot] = useState(latest?.concern_id ?? "");
  const hub = people.find(p => p.id === (counterpart?.hub_id ?? central));
  const partners = people.filter(p => p.id !== hub?.id && p.id !== counterpart?.other_id && p.concerns.length);
  const other = partners.find(p => p.id === partner);
  const concern = other?.concerns.find(c => c.id === root) ?? (other?.concerns.length === 1 ? other.concerns[0] : null);
  return (
    <div className="grid gap-4 text-sm">
      <div className="grid gap-3 md:grid-cols-2">
        <label className="grid min-w-0 gap-1">Central character
          <select className="field w-full" disabled={!!counterpart} value={hub?.id ?? ""}
            onChange={e => { setCentral(e.target.value); setPartner(""); setRoot(""); }}>
            <option value="">Choose a character…</option>
            {people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label className="grid min-w-0 gap-1">{kind === "research" ? "Research peer" : "Partner at home"} · opens the scene
          <select className="field w-full" disabled={!hub || !partners.length} value={other?.id ?? ""}
            onChange={e => { setPartner(e.target.value); setRoot(""); }}>
            <option value="">{hub && !partners.length ? "No eligible partner" : "Choose a partner…"}</option>
            {partners.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
      </div>
      {other && <div className="grid min-w-0 gap-1">
        {other.concerns.length > 1 ? <label className="grid min-w-0 gap-1">{other.name}’s opening concern
          <select className="field w-full" value={concern?.id ?? ""} onChange={e => setRoot(e.target.value)}>
            <option value="">Choose an active concern…</option>
            {other.concerns.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
        </label> : <p>{other.name}’s opening concern</p>}
        {concern && <p className="text-soft">{concern.title}</p>}
        {concern?.condition && <p className="text-muted">Settled when · {concern.condition}</p>}
      </div>}
      <button className="btn w-fit" disabled={!hub || !other || !concern} onClick={() => {
        if (!hub || !other || !concern) return;
        const draft = suggestFrame(project, kind, latest?.revision ?? 0, hub, other, concern.id);
        if (draft) begin(draft);
      }}>Preview suggestions</button>
    </div>
  );
}

type Review = { row: FrameVersion | FrameInput; people: FramePerson[]; change?: (row: FrameInput) => void };

function FrameDetails({ row, people, change }: Review) {
  const hub = people.find(p => p.id === row.hub_id)!;
  const other = people.find(p => p.id === row.other_id)!;
  const concern = other.concerns.find(c => c.id === row.concern_id)!;
  function fact(key: keyof FrameFacts, label: string) {
    return change ? <label className="grid gap-1">{label}
      <textarea rows={3} className="field w-full" value={row.facts[key]}
        onChange={e => change({ ...row, approve: false, facts: { ...row.facts, [key]: e.target.value } })} />
    </label> : <div><h4 className="text-muted">{label}</h4><p className="whitespace-pre-wrap">{row.facts[key]}</p></div>;
  }
  return (
    <div className="grid gap-5 text-sm [overflow-wrap:anywhere]">
      <div><p><strong>{other.name} opens with {hub.name}</strong> · {concern.title}</p>
        {concern.condition && <p className="text-muted">Settled when · {concern.condition}</p>}
        {!hub.concerns.length && <p className="text-warn">{hub.name} has no active concern.
          Both people need an active goal for this encounter to play.</p>}
        {concern.held && <p className="text-warn">Hold back is active for this concern. {other.name} won’t initiate
          this scene in a new rehearsal opening on this story day.</p>}
      </div>
      <section className="grid gap-3">
        <h3 className="eyebrow">Shared facts</h3>
        <div className="grid gap-4 md:grid-cols-2">
          {fact("hubWork", hub.name + " · workplace and role")}
          {fact("otherWork", other.name + " · workplace and role")}
          {fact("standing", "Who can ask for what?")}
          {fact("exchange", "What can they offer each other?")}
        </div>
      </section>
      <section className="grid gap-3 border-t border-line pt-5">
        <h3 className="eyebrow">Private readings</h3>
        {change && <p className="text-muted">Write each person’s starting interpretation in their own voice.
          Choose the rule they follow under pressure and what they know about their own result or personal stake.
          Leave it Unknown if the approved notes don’t support a choice.</p>}
        <div className="grid gap-6 md:grid-cols-2">
          {(["hub", "other"] as const).map(role => {
            const person = role === "hub" ? hub : other;
            const peer = role === "hub" ? other : hub;
            const side = row.policy[role];
            const behavior: Partial<Record<FrameSide["behavior"], string>> = behaviorOptions[row.kind][role];
            const update = (patch: Partial<FrameSide>) => change?.({
              ...row, approve: false, policy: { ...row.policy, [role]: { ...side, ...patch } },
            });
            return (
              <section key={role} className="grid min-w-0 content-start gap-3">
                <h4 className="text-base font-medium">{person.name} on {peer.name}</h4>
                <div className="text-xs text-muted">Rules v{person.revision} ·{" "}
                  <Link className="link-accent" target="_blank" href={"/projects/" + row.project_id + "/items/" + person.id}>
                    Open profile v{person.profile} ↗
                  </Link>
                  {change && person.relationships && <p className="mt-2">Profile cue · {person.relationships}</p>}
                </div>
                {fact(role === "hub" ? "hubReading" : "otherReading", "How I see us")}
                {change ? <>
                  <label className="grid gap-1">Starting outlook
                    <select className="field w-full" value={side.outlook}
                      onChange={e => update({ outlook: e.target.value as FrameSide["outlook"] })}>
                      {Object.entries(outlookOptions).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                    </select>
                  </label>
                  <label className="grid gap-1">Approved rule
                    <select className="field w-full" value={side.rule} onChange={e => update({ rule: Number(e.target.value) })}>
                      {person.rules.map((line, i) => <option key={i} value={i+1}>{i+1} · {line}</option>)}
                    </select>
                    <span className="text-soft">{person.rules[side.rule-1]}</span>
                  </label>
                  <label className="grid gap-1">How the rule plays here
                    <select className="field w-full" value={side.behavior}
                      onChange={e => update({ behavior: e.target.value as FrameSide["behavior"] })}>
                      {Object.entries(behavior).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                    </select>
                  </label>
                  <label className="grid gap-1">My knowledge
                    <select className="field w-full" value={side.knowledge}
                      onChange={e => update({ knowledge: e.target.value as FrameSide["knowledge"] })}>
                      {lenses.map(([id, label]) => <option key={id} value={id}
                        disabled={id !== "unknown" && !person.knowledge[id].trim()}>{id === "unknown" ? "Unknown" : label}</option>)}
                    </select>
                    {person.knowledge[side.knowledge].trim() &&
                      <span className="text-soft">{knowledgeText(person.knowledge[side.knowledge])}</span>}
                  </label>
                </> : <>
                  <p>{outlookOptions[side.outlook]} · {behavior[side.behavior]}</p>
                  <p className="text-soft">Rule {side.rule} · {person.rules[side.rule-1]}</p>
                  <p>{lenses.find(([id]) => id === side.knowledge)?.[1]} · {knowledgeText(person.knowledge[side.knowledge])}</p>
                </>}
                {side.behavior === "share" && <p className="text-muted">
                  Admitting a mistake requires <strong>Knows</strong> and room to speak freely.
                  With Unknown or Deliberately withholds, the peer can ask about a test without claiming a result.</p>}
                {side.behavior === "pursue" && <p className="text-muted">
                  Acting on a separate offer requires <strong>Knows</strong>. With Unknown or Deliberately withholds,
                  the request for time leaves the offer unconfirmed.</p>}
              </section>
            );
          })}
        </div>
      </section>
    </div>
  );
}

export function FrameCard(props: Props) {
  const { kind, latest, approved, counterpart, people } = props;
  // Preserve the draft's source IDs and revision across background refreshes.
  const [edit, setEdit] = useState<FrameInput | null>(null);
  const [review, setReview] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const row = edit ?? latest;
  const stale = row && sourceProblem(row, people);
  const conflict = edit && edit.revision !== (latest?.revision ?? 0);
  const mismatch = row && pairingProblem(row, counterpart);
  const problem = edit && checkFrame(edit);
  const canApprove = review && latest?.status === "draft" && !mismatch;
  const blocked = !!(pending || stale || conflict || problem);
  const active = approved && !sourceProblem(approved, people);

  function begin(input: FrameInput | null, fromSaved = false) {
    setError("");
    setEdit(input);
    setReview(fromSaved);
  }
  function save(approve: boolean) {
    if (!edit || blocked || (approve && !canApprove)) return;
    setError("");
    start(async () => {
      const result = await saveFrame({ ...edit, approve })
        .catch(() => ({ error: "The save couldn’t be confirmed. Reload to check the latest revision." }));
      if (result.error) setError(result.error);
      else begin(null);
    });
  }

  return (
    <article className="panel grid min-w-0 gap-5 p-5 sm:p-7">
      <header className="grid gap-2">
        <p className="eyebrow">{kind === "research" ? "01 · Morning" : "02 · Evening"}</p>
        <h2 className="display text-3xl">{kind === "research" ? "Research peers" : "Partners at home"}</h2>
        <p className="text-sm text-soft">{kind === "research"
          ? "One researcher asks how to test their own result. A peer can question the method. Neither controls the other’s release."
          : "The partner has plans of their own and needs an answer about shared time. They can observe how the other responds."}</p>
        <p className="text-sm" aria-live="polite">
          {edit ? "Unsaved edits" : latest ? (latest.status === "draft" ? "Draft" : "Approved") + " · v" + latest.revision : "No draft yet"}
          {active && approved.revision !== latest?.revision && " · v" + approved.revision + " remains approved"}
          {latest?.status === "approved" && !active && " · needs review"}
        </p>
      </header>
      {stale && <p className="text-sm text-warn">{stale}</p>}
      {conflict && <p role="alert">A newer revision is available. Cancel to review it before saving.</p>}
      {mismatch && <p className="text-sm text-warn">{mismatch}</p>}
      {edit ? <>
        {!review && <p className="text-sm text-muted">These suggestions are a starting point. Check workplace details
          against the profiles and revise the readings and choices before saving. Each text field allows 500 characters.</p>}
        {!stale && <fieldset className="min-w-0" disabled={pending || !!conflict}>
          <FrameDetails row={edit} people={people} change={setEdit} />
        </fieldset>}
        {problem && <p className="text-sm text-warn">{problem}</p>}
        {error && <p role="alert" className="text-sm text-warn">{error}</p>}
        <div className="flex flex-wrap gap-3">
          <button className="btn" disabled={blocked} onClick={() => save(false)}>Save draft</button>
          {canApprove && <button className="btn-primary" disabled={blocked} onClick={() => save(true)}>Approve relationship</button>}
          <button className="btn-quiet" disabled={pending} onClick={() => begin(null)}>Cancel</button>
        </div>
      </> : <>
        {latest && !stale && <>
          <FrameDetails row={latest} people={people} />
          <button className="btn w-fit" onClick={() => begin({ ...latest, approve: false }, true)}>
            {latest.status === "draft" ? "Review draft" : "Edit as a new draft"}
          </button>
        </>}
        {latest && !stale ? <details className="text-sm">
          <summary className="mb-3 cursor-pointer">Choose a new pair or concern</summary>
          <PairPicker {...props} begin={begin} />
        </details> : <PairPicker {...props} begin={begin} />}
      </>}
    </article>
  );
}
