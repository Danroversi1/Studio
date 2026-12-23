import type { FieldKey, Proposal } from "./fields";

type Facts = Partial<Record<FieldKey, string>>;

// A single quote or a mention of stress is valid in many profiles. Flag the
// specific three-field shift only when every signal agrees. Never move prose
// automatically or include a character's private text in the error.
export function profileIntegrityError(fields: Facts): string | null {
  const stressInWriting = /^\s*(?:as stress|under stress|rising stress|at high stress|when stressed|when troubled)\b/im;
  const instructionsInSamples = /^\s*(?:if writing|when writing|in public writing|for an audience|in a public post|write for|write with)\b/im;
  const dialogueInPressure = /^\s*["“][^\r\n]+["”]\s*$/m;
  if (
    stressInWriting.test(fields.writing ?? "") &&
    instructionsInSamples.test(fields.samples ?? "") &&
    dialogueInPressure.test(fields.pressure ?? "")
  ) {
    return "Several fields look shifted. Check the stress cues in “How they write for an audience”, writing advice in “Lines in their own words”, and dialogue in “Under pressure”. Move each passage to the matching field and review the rest before saving.";
  }
  return null;
}

// Match character_proposal_decide's append, space trim, fallback and 4,000
// character limit so Accept checks the same profile that would be stored.
export function withProposal(fields: Facts, proposal: Pick<Proposal, "field" | "text">, edit?: string): Facts {
  const prior = fields[proposal.field];
  const trim = (s: string) => s.replace(/^ +| +$/g, "");
  const text = trim(edit ?? "") || trim(proposal.text);
  const appended = prior ? prior + "\n" + text : text;
  return { ...fields, [proposal.field]: Array.from(appended).slice(0, 4000).join("") };
}
