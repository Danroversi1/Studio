// Whether the cloud mood judge (Cloudflare Workers AI) has its keys. No model call here, so
// screens can show the setting without importing the judge itself. The account ID is the same
// Cloudflare account as R2's, so R2_ACCOUNT_ID is used when CLOUDFLARE_ACCOUNT_ID isn't set.
export function cloudAccountId(env: Record<string, string | undefined> = process.env): string {
  return (env.CLOUDFLARE_ACCOUNT_ID || env.R2_ACCOUNT_ID || "").trim();
}

export function cloudJudgeConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean(cloudAccountId(env) && env.CLOUDFLARE_AI_TOKEN?.trim());
}
