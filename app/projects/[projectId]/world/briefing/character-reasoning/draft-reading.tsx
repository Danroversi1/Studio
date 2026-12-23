"use client";

import { useRef, useState } from "react";
import { draftReading } from "./actions";
import { evidenceLabels, moveNames, type Proposal, type ReasoningEncounter, type ReasoningPreview } from "@/lib/characters/reasoning-types";

// Render only for a funded director session. A request sends one observer's
// scratch notes. Never send the partner's reading, a prompt, or model output.
export function DraftReading({ preview, encounter, day, slot }: {
  preview: ReasoningPreview; encounter: ReasoningEncounter; day: number; slot: 0 | 1;
}) {
  const [reply, setReply] = useState<Proposal | null>(null);
  const [error, setError] = useState(false);
  const [pending, setPending] = useState(false);
  const started = useRef(false);
  async function request() {
    if (started.current) return;
    started.current = true;
    setPending(true);
    const { project, witnessed, signal, sides } = encounter;
    const other = sides[slot === 0 ? 1 : 0];
    try {
      const result = await draftReading({
        project, day, witnessed, signal, self: sides[slot], partner: { id: other.id, revision: other.revision },
        name: preview.name, partnerName: preview.partnerName, stress: preview.stress,
      });
      if (result) setReply(result);
      else setError(true);
    } catch {
      setError(true);
    } finally {
      setPending(false);
    }
  }

  return <div className="grid gap-2 border-t border-line pt-3" aria-live="polite">
    {reply ? <>
      <p className="eyebrow">Model draft · Director review</p>
      <blockquote className="text-base">{reply.interpretation}</blockquote>
      <p>{reply.why}</p>
      <p className="text-muted">Rule {reply.rule} · {reply.evidence.map(key => evidenceLabels[key]).join(" · ")}</p>
      <p><strong>Possible next move</strong> · {moveNames[reply.nextMove]}</p>
      <p className="text-base">{reply.question}</p>
      <p className="text-xs text-muted">Check the reading against the evidence. The move hasn’t happened.</p>
    </> : error ? <p role="alert">No draft available. Check the day, approvals and budget. A request may have used
      its allowance. Studio won’t repeat it.</p> : <>
      <p className="text-xs text-muted">Send this person’s input to Anthropic for one private draft. This reserves
        1¢ of the daily allowance even if the request fails. The film budget records actual usage.</p>
      <button type="button" className="btn w-fit" disabled={pending} onClick={request}>
        {pending ? "Waiting for draft…" : "Draft " + preview.name + "’s reading · 1¢ reserved"}
      </button>
    </>}
  </div>;
}
