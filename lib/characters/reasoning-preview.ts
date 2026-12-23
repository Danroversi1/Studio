import { observerInputs } from "./reasoning-pairs";
import { buildReasoningPrompt } from "./reasoning";
import type { ObserverInput, ReasoningPerson, ReasoningEncounter, ReasoningPreview } from "./reasoning-types";

function preview(input: ObserverInput): ReasoningPreview {
  return {
    actor: input.self.id, stress: input.self.stress, name: input.self.name, partnerName: input.partnerName,
    outlook: input.outlook, nextOutlook: input.nextOutlook, prompt: buildReasoningPrompt(input),
  };
}

export function previewEncounter(cast: ReasoningPerson[], encounter: ReasoningEncounter): [ReasoningPreview, ReasoningPreview] {
  const [first, second] = observerInputs(cast, encounter);
  return [preview(first), preview(second)];
}
