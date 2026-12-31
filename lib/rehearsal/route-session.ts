import type { routeDecisions } from "./route-decisions";
import type { PairPerspective } from "./frames";

// Keep the client-side goal engine independent of the server's booking ledger.
// Bridge the existing synchronous observation and goal callbacks for this
// one encounter only. The capability is never serialized on a scene or seed.
export type RouteSession = ReturnType<typeof routeDecisions>;
const sessions = new WeakMap<PairPerspective, RouteSession>();
export function attachRoutes(pair: PairPerspective, session: RouteSession) {
  sessions.set(pair, session);
}
export function takeRoutes(pair: PairPerspective) {
  const session = sessions.get(pair);
  sessions.delete(pair);
  return session;
}
