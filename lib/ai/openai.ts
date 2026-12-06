// SERVER ONLY. The one place Studio talks to OpenAI's text models (Responses API). The key
// lives in the server's environment (OPENAI_API_KEY) and never reaches the browser; no
// ChatGPT login, session or cookie is involved. Settings:
//   OPENAI_POST_MODEL              which model drafts posts (default gpt-6.2-sol)
//   OPENAI_POST_MAX_OUTPUT_TOKENS  the most it may write per call (default 3000, 500–8000)
import { noteModelCall } from "./model-calls";

// USD per million tokens, from OpenAI's published pricing (checked 2026-12-06).
// Keep in sync with https://developers.openai.com/api/docs/pricing.
const PRICES: Record<string, { input: number; output: number }> = {
  "gpt-6.2-astra": { input: 8, output: 40 }, "gpt-6-astra": { input: 10, output: 50 },
  "gpt-6.2-sol": { input: 2, output: 10 }, "gpt-6.1-sol": { input: 2, output: 10 },
  "gpt-6.1-terra": { input: 1, output: 5 }, "gpt-6-luna": { input: 0.1, output: 0.5 },
};
/** A model we have no price for is charged at the dearest rate, so the budget is never understated. */
const FALLBACK_PRICE = { input: 10, output: 50 };
export const OPENAI_DEFAULT_MODEL = "gpt-6.2-sol";

type Env = Record<string, string | undefined>;
export const openaiConfigured = (env: Env = process.env) => Boolean(env.OPENAI_API_KEY?.trim());
export function openaiSettings(env: Env = process.env) {
  const n = Number(env.OPENAI_POST_MAX_OUTPUT_TOKENS);
  return {
    model: env.OPENAI_POST_MODEL?.trim() || OPENAI_DEFAULT_MODEL,
    maxOutputTokens: Number.isFinite(n) && n > 0 ? Math.min(8000, Math.max(500, Math.round(n))) : 3000,
  };
}

export interface OpenAIUsage { input_tokens: number; output_tokens: number }
export function openaiCostUsd(model: string, u: OpenAIUsage): number {
  const p = PRICES[model] ?? FALLBACK_PRICE;
  return Math.ceil((u.input_tokens * p.input + u.output_tokens * p.output) / 100) / 10_000;
}

export type OpenAIErrorKind = "not_configured" | "bad_key" | "quota" | "rate_limit" | "model" | "truncated" | "failed";
const MESSAGE: Record<OpenAIErrorKind, string> = {
  not_configured: "OpenAI isn't connected yet. Add OPENAI_API_KEY to the server's environment variables (Vercel), then redeploy.",
  bad_key: "OpenAI refused the API key. Check OPENAI_API_KEY in the server's environment variables.",
  quota: "The OpenAI account is out of credit or over its spending limit. Check billing at platform.openai.com.",
  rate_limit: "OpenAI is limiting requests right now. Wait a minute and try again.",
  model: "OpenAI doesn't recognise the model in OPENAI_POST_MODEL. Check the name.",
  truncated: "OpenAI ran out of room before finishing. Raise OPENAI_POST_MAX_OUTPUT_TOKENS or try again.",
  failed: "OpenAI couldn't draft just now. Try again.",
};
export class OpenAIError extends Error {
  constructor(readonly kind: OpenAIErrorKind, readonly usage: OpenAIUsage = { input_tokens: 0, output_tokens: 0 }) { super(MESSAGE[kind]); }
}

/** All the text of a Responses API result (the output array can hold several items). */
export function outputText(body: unknown): string {
  const b = body as { output_text?: unknown; output?: { type?: string; content?: { type?: string; text?: string }[] }[] } | null;
  if (typeof b?.output_text === "string" && b.output_text) return b.output_text;
  return (b?.output ?? []).filter((o) => o.type === "message").flatMap((o) => o.content ?? [])
    .filter((c) => c.type === "output_text" && typeof c.text === "string").map((c) => c.text).join("");
}

export function errorKind(status: number, code: string, type: string): OpenAIErrorKind {
  if (code === "insufficient_quota" || type === "insufficient_quota" || code === "billing_hard_limit_reached") return "quota";
  if (status === 401 || code === "invalid_api_key") return "bad_key";
  if (status === 429) return "rate_limit";
  if (code === "model_not_found" || (status === 404)) return "model";
  return "failed";
}

/** One server-side call. `json` asks for a JSON object back. */
export async function openaiText(input: { instructions: string; input: string; json?: boolean }, opts: { env?: Env; fetchImpl?: typeof fetch } = {}):
  Promise<{ text: string; usage: OpenAIUsage; model: string; costUsd: number }> {
  const env = opts.env ?? process.env;
  if (!openaiConfigured(env)) throw new OpenAIError("not_configured");
  const { model, maxOutputTokens } = openaiSettings(env);
  const call = (withFormat: boolean) => {
    noteModelCall("openai", "/v1/responses");
    return (opts.fetchImpl ?? fetch)("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.OPENAI_API_KEY!.trim()}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model, instructions: input.instructions, input: input.input, max_output_tokens: maxOutputTokens, reasoning: { effort: "low" }, store: false,
        ...(withFormat && input.json ? { text: { format: { type: "json_object" } } } : {}),
      }),
      signal: AbortSignal.timeout(100_000),
    });
  };
  let res: Response;
  try {
    res = await call(true);
    // A model that doesn't take these options: ask again plainly (the answer is still parsed as JSON).
    if (res.status === 400 && input.json) res = await call(false);
  } catch { throw new OpenAIError("failed"); }
  const body = (await res.json().catch(() => null)) as { status?: string; error?: { code?: string; type?: string } | null; usage?: { input_tokens?: number; output_tokens?: number } } | null;
  const usage = { input_tokens: body?.usage?.input_tokens ?? 0, output_tokens: body?.usage?.output_tokens ?? 0 };
  if (!res.ok) throw new OpenAIError(errorKind(res.status, String(body?.error?.code ?? ""), String(body?.error?.type ?? "")), usage);
  const text = outputText(body);
  if (body?.status === "incomplete" || !text.trim()) throw new OpenAIError(body?.status === "incomplete" ? "truncated" : "failed", usage);
  return { text, usage, model, costUsd: openaiCostUsd(model, usage) };
}
