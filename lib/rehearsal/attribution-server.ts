import "server-only";
import { privateJudgment } from "../ai/private-judgment";
import { attributionRequest, personalReading, type Opening } from "./attribution";
import { compareLearning } from "./learning";

// Internal adapter for the controlled trial. Never accept an opening from a
// client. No scheduled execution or live write path. One observation per call.
export async function judgeOutcome(project: string, openDay: number, opening: Opening, observation: string) {
  compareLearning({ ...opening, attributions: [] });
  const job = attributionRequest(opening, observation);
  if (!job) return null;
  return privateJudgment({
    project,
    day: openDay,
    purpose: "attribution",
    system: job.system,
    schema: job.schema,
    input: job.input,
    maxTokens: 650,
    parse(raw) {
      if (opening.perspective) personalReading(raw);
      job.parse(raw);
      return raw;
    },
  });
}
