// Server callers pass the deployment environment. Only the issue code crosses
// the server boundary. Presence alone cannot prove a scheduler has run.
export type SetupIssue = "worker" | "scheduler" | null;

export function dailySetupIssue(env: Record<string, string | undefined>): SetupIssue {
  if (!env.NEXT_PUBLIC_SUPABASE_URL?.trim() || !env.SUPABASE_SERVICE_ROLE_KEY?.trim()) return "worker";
  return env.CRON_SECRET?.trim() ? null : "scheduler";
}

// Prepare now uses the worker directly. It still requires an enabled schedule
// and the usual director, version, pause and claim checks.
export function setupWarning(issue: SetupIssue, action: "enable" | "prepare") {
  if (issue === "worker") return "Studio needs its database connection for daily rehearsals. You can still explore the cast and watch saved runs.";
  if (issue === "scheduler" && action === "enable") return "Studio needs a scheduler credential before rehearsals can run automatically.";
  return null;
}
