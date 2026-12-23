// The view calculates the current choice against the database generation.
// Never infer it from the staged preference or from schedule enablement.
type Policy = { current_enabled: boolean; enabled: boolean; version: number; schedule_version: number };
type Result = { data: Policy | null; error: { code: string } | null };
export type RouteSetting = { current: boolean; next: boolean; version: number };

export function routeSetting(result: Result, scheduleVersion?: number): RouteSetting | null {
  if (result.error) return null;
  const row = result.data;
  if (row === null) return { current: false, next: false, version: 0 };
  if (!row || typeof row.enabled !== "boolean" || typeof row.current_enabled !== "boolean" ||
      !Number.isSafeInteger(row.version) || row.version < 1 ||
      !Number.isSafeInteger(row.schedule_version) || row.schedule_version < 0 ||
      (row.current_enabled && row.schedule_version === 0) ||
      (scheduleVersion !== undefined && scheduleVersion !== row.schedule_version)) return null;
  return { current: row.current_enabled, next: row.enabled, version: row.version };
}

export function scheduledRoutes(result: Result): { routeLearning?: true } {
  // A deployment without the migration can keep using the historical behavior.
  if (result.error && ["42P01", "PGRST205"].includes(result.error.code)) return {};
  const policy = routeSetting(result);
  if (!policy) throw Error("Incomplete route learning setting");
  return policy.current ? { routeLearning: true } : {};
}
