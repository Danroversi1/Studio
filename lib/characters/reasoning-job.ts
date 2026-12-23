import type { Judgment } from "../ai/judgment-run";
import { observerInput } from "./reasoning-pairs";
import { buildReasoningPrompt, readProposal } from "./reasoning";
import type { ObserverInput, Proposal, ReadingRequest, ReasoningPerson } from "./reasoning-types";

// The caller supplies a fresh, director-authorized roster. Only the hypothetical
// encounter is editable. No client-supplied profile, menu, instruction or
// proposed answer is trusted, even if submitted alongside that encounter.
export function readingJob(data: { project: string; day: number; cast: ReasoningPerson[]; available: boolean },
  request: ReadingRequest): Judgment<Proposal> {
  if (!data.available || data.project !== request.project || data.day !== request.day)
    throw Error("Reading unavailable");
  const input = observerInput(data.cast, request, request.self, request.partner);
  if (input.self.stress !== request.stress || input.self.name !== request.name || input.partnerName !== request.partnerName)
    throw Error("The cast changed. Preview again.");
  return observerJudgment(data.project, data.day, input);
}

// Both the interactive desk and leased worker use this exact prompt, constrained
// reply schema and validation. Each caller authorizes its own evidence source.
export function observerJudgment(project: string, day: number, input: ObserverInput): Judgment<Proposal> {
  const prompt = buildReasoningPrompt(input);
  return {
    project, day, purpose: "character_reading",
    input: JSON.parse(prompt.user), system: prompt.system, maxTokens: 800,
    schema: {
      type: "object", additionalProperties: false,
      required: ["interpretation", "why", "nextMove", "question", "rule", "evidence"],
      properties: {
        interpretation: { type: "string" }, why: { type: "string" }, question: { type: "string" },
        nextMove: { type: "string", enum: [...prompt.allowed] },
        rule: { type: "integer" },
        evidence: { type: "array", items: { type: "string", enum: [...prompt.evidence] } },
      },
    },
    parse(raw) {
      const proposal = readProposal(prompt, raw);
      if (!proposal) throw Error("Invalid reading");
      return proposal;
    },
  };
}
