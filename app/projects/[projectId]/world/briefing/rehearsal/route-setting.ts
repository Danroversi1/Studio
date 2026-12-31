type Policy = { current_enabled: boolean; enabled: boolean; version: number; schedule_version: number };
type Result = { data: Policy | null; error: { code: string } | null };
export type RouteSetting = { current: boolean; next: boolean; version: number };

// Only the optional setting gets this boundary. All other inputs still fail
// normally. Supabase can return a structured error or reject the request.
export async function readRoutePolicy(read: () => PromiseLike<Result>): Promise<Result | null> {
  try {
    return await read();
  } catch {
    return null;
  }
}

// A completed run pins the actual choice, including a first morning that
// fell back to off. Until then, the view supplies the generation's choice.
export function routeSetting(result: Result | null, scheduleVersion?: number, pinned?: boolean): RouteSetting | null {
  if (!result || result.error !== null) return null;
  const row = result.data;
  if (row === null) return { current: pinned ?? false, next: false, version: 0 };
  if (!row || typeof row.enabled !== "boolean" || typeof row.current_enabled !== "boolean" ||
      !Number.isSafeInteger(row.version) || row.version < 1 ||
      !Number.isSafeInteger(row.schedule_version) || row.schedule_version < 0 ||
      (row.current_enabled && row.schedule_version === 0) ||
      (scheduleVersion !== undefined && scheduleVersion !== row.schedule_version)) return null;
  return { current: pinned ?? row.current_enabled, next: row.enabled, version: row.version };
}

export function scheduledRoutes(result: Result | null): { routeLearning?: true; routeVersion?: 2 } {
  const policy = routeSetting(result);
  // Never log the provider error, project, URL, or response. daily.ts still
  // honors the parent seed over this default throughout an existing chain.
  if (!policy) console.warn("Route learning setting unavailable. A fresh rehearsal will start with it off.");
  return policy?.current ? { routeLearning: true, routeVersion: 2 } : {};
}
