// Whether the cloud mood judge (Cloudflare Workers AI) has its keys. No model call here, so
// screens can show the setting without importing the judge itself.
export function cloudJudgeConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean(env.CLOUDFLARE_ACCOUNT_ID?.trim() && env.CLOUDFLARE_AI_TOKEN?.trim());
}
