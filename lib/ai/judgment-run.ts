import { costUsd, type Usage } from "./pricing";

export const judgmentModel = "claude-haiku-5-5";
export type Judgment<T> = {
  project: string;
  day: number;
  purpose: "voice" | "relevance" | "attribution" | "character_reading";
  system: string;
  input: unknown;
  schema: Record<string, unknown>;
  maxTokens: number;
  parse: (raw: unknown) => T;
};

type Session = { uid: string; director: boolean; available: boolean; openDay: number };
type Receipt = {
  p_project: string;
  p_uid: string;
  p_task: string;
  p_model: string;
  p_usage: Usage;
  p_cost_usd: number;
  p_ok: boolean;
};
type Services = {
  session: () => Promise<Session>;
  reserveReading?: () => Promise<boolean>;
  generate: (json: string) => Promise<{ text?: string; complete: boolean; usage: Usage }>;
  bill: (receipt: Receipt) => Promise<void>;
};

// This boundary is shared by all private exercises. The service role gets
// numeric usage and the task label only. Never log the submitted story or reply.
export async function runJudgment<T>(job: Judgment<T>, api: Services): Promise<T> {
  const data = JSON.stringify(job.input);
  if (
    !data ||
    Buffer.byteLength(data) > 24000 ||
    !Number.isSafeInteger(job.maxTokens) ||
    job.maxTokens < 1 ||
    job.maxTokens > 3000 ||
    !Number.isSafeInteger(job.day) ||
    job.day < 1
  )
    throw Error("Invalid judgment request");
  const auth = await api.session();
  if (!auth.uid || !auth.director || auth.openDay !== job.day || !auth.available)
    throw Error("Recheck access, story day and film budget");
  if (job.purpose === "character_reading") {
    // A reading consumes one full cent of the independent request allowance.
    // Bound text, schema and output before reserving. Recheck the allowance
    // against Studio's price table if the shared model ever changes.
    const bytes = Buffer.byteLength(data) + Buffer.byteLength(job.system) + Buffer.byteLength(JSON.stringify(job.schema));
    if (bytes > 32000 || job.maxTokens > 800 ||
        costUsd(judgmentModel, { input_tokens: 40000, output_tokens: 800 }) > 0.01 ||
        !api.reserveReading || (await api.reserveReading()) !== true)
      throw Error("Character reading unavailable");
  }
  let usage: Usage = {};
  let success = false;
  try {
    const reply = await api.generate(data);
    for (const k of [
      "input_tokens",
      "output_tokens",
      "cache_creation_input_tokens",
      "cache_read_input_tokens",
    ] as const) {
      const v = reply.usage[k];
      if (typeof v === "number" && Number.isSafeInteger(v) && v >= 0) usage[k] = v;
    }
    if (!reply.complete || !reply.text) throw Error("Incomplete result");
    const result = job.parse(JSON.parse(reply.text));
    success = true;
    return result;
  } finally {
    // Exactly one attempt to account for this request, even if validation failed.
    // A lost receipt must not trigger another charge or another generation.
    await api.bill({
      p_project: job.project,
      p_uid: auth.uid,
      p_task: "private_" + job.purpose,
      p_model: judgmentModel,
      p_usage: usage,
      p_cost_usd: costUsd(judgmentModel, usage),
      p_ok: success,
    });
  }
}
