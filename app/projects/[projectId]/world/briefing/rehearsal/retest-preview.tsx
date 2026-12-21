"use client";

import { useMemo } from "react";
import type { ExchangeHistory as History } from "@/lib/rehearsal/exchange-memory";
import { rehearsalRetests } from "@/lib/rehearsal/retest-schedule";
import type { RetestCase } from "@/lib/rehearsal/retests";
import { sharingFor, type Sharing } from "@/lib/rehearsal/sharing";
import { DAYS, type Pressure, type Run, type Seed, type Step } from "@/lib/rehearsal/types";

const action = {
  share: "Sent for review",
  challenge: "Sent a challenge",
  withhold: "Kept private",
  wait: "Chose to wait",
  audit: "Private check",
};

const answerLabel = { hold: "Work on hold", ask: "Asked for another example", continue: "Work continues" };

const observationLabel = {
  silence: "No reply yet",
  ask: "Another example requested",
  discovery: "Another copy received",
  checked: "Time spent checking",
};

// Only the recipient’s own message is visible on their day. A sender’s
// decision and its private reasoning stay on the step where they acted.
function followUps(step: Step, name: (id: string) => string) {
  const items: { key: string; request: string; label: string; text: string; why?: string }[] = [];
  for (const note of step.notices ?? [])
    items.push({
      key: JSON.stringify(["notice", note.request, note.from, note.sent]),
      request: note.request,
      label: "Follow-up from " + name(note.from) + " · Sent on Day " + note.sent,
      text: note.text,
    });
  for (const receipt of step.observations ?? [])
    if (receipt.actor === step.actor && receipt.day === step.day)
      items.push({
        key: receipt.id,
        request: receipt.request,
        label: observationLabel[receipt.kind] + " · About Day " + receipt.actionDay,
        text: receipt.text,
      });
  const move = step.nextMove;
  if (move)
    items.push({
      key: "move-" + move.receipt,
      request: move.request,
      label: move.recipient ? "Follow-up sent" : "Next decision",
      text: move.text,
      why: move.why,
    });
  return items;
}

export function ExchangeHistory({ history }: { history: History }) {
  return (
    <p className="text-sm text-soft">
      Replies within three days {history.prompt} · Later replies {history.late} · Still waiting{" "}
      {history.waiting} · Demands received {history.pressure}
    </p>
  );
}

export function RetestDay({ step, name }: { step: Step; name: (id: string) => string }) {
  const { labReplies, dispatch, inbox, answer, feedback, silence, relief, mistake } = step;
  const later = followUps(step, name);
  if (
    !labReplies?.length &&
    !dispatch &&
    !inbox?.length &&
    !answer &&
    !feedback?.length &&
    !later.length &&
    !silence &&
    !relief &&
    !mistake &&
    !step.viewChanges?.length
  )
    return null;
  return (
    <div className="grid gap-3 bg-accent-soft p-4">
      {labReplies?.map((reply) => (
        <div key={reply.request}>
          <p className="eyebrow">Private lab reply</p>
          <p className="mt-1">{reply.text}</p>
        </div>
      ))}
      {inbox?.map((note) => (
        <div key={note.request}>
          <p className="eyebrow">
            Received from {name(note.sender)} · Sent on Day {note.sent}
          </p>
          <p className="mt-1">{note.text}</p>
          <p className="mt-1 font-medium">{note.question}</p>
        </div>
      ))}
      {feedback?.map((reply) => (
        <div key={reply.request}>
          <p className="eyebrow">
            Reply from {name(reply.from)} · Sent on Day {reply.sent}
          </p>
          <p className="mt-1">{reply.text}</p>
        </div>
      ))}
      {answer && (
        <div>
          <p className="eyebrow">{answerLabel[answer.kind]}</p>
          <p className="mt-1 font-medium">{answer.text}</p>
          <details className="mt-1 text-soft">
            <summary className="cursor-pointer">Why this response?</summary>
            <p>{answer.why}</p>
          </details>
        </div>
      )}
      {dispatch && (
        <div>
          <p className="eyebrow">{action[dispatch.kind]}</p>
          <p className="mt-1 font-medium">{dispatch.text}</p>
          <details className="mt-1 text-soft">
            <summary className="cursor-pointer">Why this action?</summary>
            <p>{dispatch.why}</p>
          </details>
        </div>
      )}
      {later.map(({ key, label, text, why }) => (
        <div key={key}>
          <p className="eyebrow">{label}</p>
          <p className="mt-1">{text}</p>
          {why && (
            <details className="mt-1 text-soft">
              <summary className="cursor-pointer">Why this decision?</summary>
              <p>{why}</p>
            </details>
          )}
        </div>
      ))}
      {silence && (
        <div>
          <p className="eyebrow">Private reaction · Stress +{silence.rise}</p>
          <p className="mt-1">{silence.reading}</p>
        </div>
      )}
      {relief && (
        <p className="eyebrow">
          Relief · {relief.reason} · Stress −{relief.drop}
        </p>
      )}
      {step.viewChanges?.map(({ partner, view, why }, i) => (
        <details key={partner + "-" + i} className="break-words text-soft">
          <summary className="cursor-pointer font-medium">
            Day {step.day} · {name(step.actor)}’s view of {name(partner)} · Director only
          </summary>
          <p className="mt-1">{why}</p>
          <p className="mt-1">
            Trust {view.trust ?? "unknown"} · Respect {view.respect ?? "unknown"}
          </p>
          <ExchangeHistory history={view} />
        </details>
      ))}
      {mistake && (
        <details className="text-soft">
          <summary className="cursor-pointer">A choice under pressure · Director only</summary>
          <p className="mt-1">
            Preferred {mistake.preferred} · Chose {mistake.taken} · Stress {mistake.stress} · Breaking point{" "}
            {mistake.threshold}
          </p>
          <p className="help">
            Chance {(mistake.chance * 100).toFixed(2)}% · Replay draw {(mistake.draw * 100).toFixed(2)}%. The
            character’s preferences stayed the same.
          </p>
        </details>
      )}
    </div>
  );
}

type Event = { key: string; day: number; actor?: string; label: string; text: string };

function timeline(record: RetestCase, steps: Step[], name: (id: string) => string) {
  const events: Event[] = record.requests.map((r) => ({
    key: "request-" + r.id,
    day: r.day,
    actor: r.actor,
    label: "Request",
    text: name(r.actor) + " asked for a retest.",
  }));
  // A completed test does not tell us who has read the result.
  if (record.resolvedDay !== null && !record.deliveries.some((d) => d.day === record.resolvedDay))
    events.push({ key: "lab", day: record.resolvedDay, label: "Lab", text: "The lab prepared its reply." });
  const requests = new Set(record.requests.map((r) => r.id));
  const waiting = new Set(record.requests.map((r) => r.actor));
  const pending = new Map<string, string>();
  // A reply and a reminder on the same thread can cross in transit.
  const message = (request: string, from: string, sent: number) => JSON.stringify([request, from, sent]);
  for (const step of steps) {
    const { actor, day, labReplies, dispatch, inbox, answer, feedback, nextMove } = step;
    for (const reply of labReplies ?? []) {
      if (!requests.has(reply.request)) continue;
      waiting.delete(actor);
      events.push({ key: "reply-" + reply.request, day, actor, label: "Private reply", text: reply.text });
    }
    if (dispatch && requests.has(dispatch.request)) {
      events.push({
        key: "dispatch-" + dispatch.request,
        day,
        actor,
        label: action[dispatch.kind],
        text: dispatch.text,
      });
      if (dispatch.recipient && (dispatch.kind === "share" || dispatch.kind === "challenge"))
        pending.set(message(dispatch.request, actor, day), dispatch.recipient);
    }
    for (const note of inbox ?? []) {
      if (!requests.has(note.request)) continue;
      pending.delete(message(note.request, note.sender, note.sent));
      events.push({ key: "inbox-" + note.request, day, actor, label: "Received", text: note.text });
    }
    if (answer && requests.has(answer.request)) {
      events.push({
        key: "answer-" + answer.request,
        day,
        actor,
        label: answerLabel[answer.kind],
        text: answer.text,
      });
      if (answer.kind === "ask") pending.set(message(answer.request, actor, day), answer.sender);
    }
    for (const reply of feedback ?? []) {
      if (!requests.has(reply.request)) continue;
      pending.delete(message(reply.request, reply.from, reply.sent));
      events.push({
        key: "feedback-" + reply.request,
        day,
        actor,
        label: "Reply received",
        text: reply.text,
      });
    }
    for (const { key, request, label, text } of followUps(step, name))
      if (requests.has(request)) events.push({ key, day, actor, label, text });
    if (nextMove?.recipient && requests.has(nextMove.request))
      pending.set(message(nextMove.request, actor, day), nextMove.recipient);
    for (const note of step.notices ?? [])
      if (requests.has(note.request)) pending.delete(message(note.request, note.from, note.sent));
  }
  return {
    events: events.sort((a, b) => a.day - b.day),
    waiting: [...waiting],
    pending: [...new Set(pending.values())],
  };
}

export function sharingKey(seed: Seed, actor: string, c: Pressure) {
  return JSON.stringify([seed.day, seed.anchor, actor, c.id, c.test]);
}

type Props = {
  seed: Seed;
  result: Run;
  follow: (actor: string, day: number) => void;
  learning: boolean;
  onLearning: (value: boolean) => void;
  onRemember: (value: boolean) => void;
  sharing: Map<string, Sharing>;
  onSharing: (key: string, value?: Sharing) => void;
};

export function RetestPreview({
  seed,
  result,
  follow,
  learning,
  onLearning,
  onRemember,
  sharing,
  onSharing,
}: Props) {
  const cases = useMemo(() => rehearsalRetests(seed, result), [seed, result]);
  const concerns = useMemo(() => {
    const rows = new Map<string, { name: string; concern: Pressure }>();
    for (const record of cases)
      for (const r of record.requests) {
        const actor = seed.actors.find((a) => a.id === r.actor);
        const cue = result.steps.find((s) => s.actor === r.actor && s.day === r.day)?.cue;
        const concern = actor?.concerns.find((c) => c.id === cue?.concern);
        if (actor && concern) rows.set(sharingKey(seed, actor.id, concern), { name: actor.name, concern });
      }
    return rows;
  }, [seed, result, cases]);
  if (!cases.length) return null;
  const lastDay = seed.day + DAYS - 1;
  const name = (id: string) => seed.actors.find((a) => a.id === id)?.name ?? "Unknown character";
  return (
    <details className="text-sm">
      <summary className="cursor-pointer py-2 font-medium">
        Simulated retests · Who heard back by Day {lastDay}?
      </summary>
      <p className="help">
        The lab replies privately. The director can see both sides.{" "}
        {seed.emotionalFeedback
          ? "Senders notice silence after one to three days. An anxious sender may notice sooner. Under stress, a character may occasionally act against their preference."
          : "After three days without an answer, the sender can notice the silence."}{" "}
        Silence leaves the other person’s actions unknown. Private reactions stay with the person who felt
        them.
      </p>
      <p className="help mt-1">
        These lab conditions are fictional. When both runs are usable, the answers have a 50/50 chance of
        matching. A single comparison can’t establish safety or intent.
      </p>
      <label className="mt-3 flex items-center gap-2">
        <input
          type="checkbox"
          checked={learning}
          onChange={(e) => onLearning(e.target.checked)}
          className="size-5 shrink-0 accent-brand"
        />
        Learn from direct lab feedback
      </label>
      <p className="help mt-1">
        Each character can learn from their own lab replies during this run. Switch off to replay without
        those updates. The film stays unchanged.
      </p>
      <label className="mt-3 flex items-center gap-2">
        <input
          type="checkbox"
          checked={seed.relationshipLearning === true}
          onChange={(e) => onRemember(e.target.checked)}
          className="size-5 shrink-0 accent-brand"
        />
        Remember past exchanges
      </label>
      <p className="help mt-1">
        Each person remembers their own exchanges during this rehearsal. Switch off to see how they act with
        their original view of each other. Lab learning stays as set above.
      </p>
      <details className="mt-3">
        <summary className="cursor-pointer font-medium">Sharing choices for this rehearsal</summary>
        <p className="help mt-1">
          Studio suggests how to handle each result. Changes apply immediately and disappear on reload.
          Conditional results stay private.
        </p>
        {[...concerns].map(([key, { name, concern }]) => {
          const { shareable, outside, why } = sharingFor(concern.test, concern.sharing);
          const kept = sharing.has(key);
          return (
            <fieldset key={key} className="mt-3 grid min-w-0 gap-2 break-words border-t border-line py-2">
              <legend className="font-medium">
                {name} · {concern.title}
              </legend>
              <p className="help">{why}</p>
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex flex-wrap items-center gap-2">
                  Can share the result
                  <select
                    className="field w-auto max-w-full"
                    value={shareable}
                    onChange={(e) =>
                      onSharing(key, { shareable: e.target.value as Sharing["shareable"], outside })
                    }
                  >
                    <option value="yes">Yes</option>
                    <option value="no">No</option>
                    <option value="conditional">Conditional</option>
                  </select>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    className="size-5 shrink-0 accent-brand"
                    checked={outside}
                    onChange={(e) => onSharing(key, { shareable, outside: e.target.checked })}
                  />
                  Wants an outside check
                </label>
                <button
                  className="btn"
                  type="button"
                  onClick={() => onSharing(key, kept ? undefined : { shareable, outside })}
                >
                  {kept ? "Reset to draft" : "Keep draft"}
                </button>
              </div>
            </fieldset>
          );
        })}
      </details>
      {cases.map((record) => {
        const title = result.steps.find((s) => s.cue?.id === record.subject)?.cue?.title;
        const { events, waiting, pending } = timeline(record, result.steps, name);
        return (
          <section key={record.subject} className="mt-4 grid gap-3 break-words border-t border-line pt-4">
            <h3 className="text-lg font-semibold">{title ?? "Monitoring report"}</h3>
            <ol className="grid gap-3">
              {events.map(({ key, day, actor, label, text }) => (
                <li key={key} className="grid gap-1 sm:grid-cols-[11rem_1fr] sm:gap-4">
                  <div>
                    {actor ? (
                      <button
                        className="link-accent text-left"
                        type="button"
                        onClick={() => follow(actor, day)}
                      >
                        Day {day} · {name(actor)}
                      </button>
                    ) : (
                      <span className="text-soft">Day {day}</span>
                    )}
                  </div>
                  <div className="border-l-2 border-brand pl-3">
                    <p className="eyebrow">{label}</p>
                    <p className="mt-1">{text}</p>
                  </div>
                </li>
              ))}
            </ol>
            {waiting.length > 0 && (
              <p className="text-soft">Waiting for the lab · {waiting.map(name).join(", ")}</p>
            )}
            {pending.length > 0 && (
              <p className="text-soft">Message still on its way to {pending.map(name).join(", ")}.</p>
            )}
          </section>
        );
      })}
      <p className="help mt-3">
        This rehearsal counts a request for evidence as a retest when someone hears it on the day the
        requester encounters the monitoring report.
      </p>
    </details>
  );
}
