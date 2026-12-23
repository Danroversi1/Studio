import { recorded } from "./exploration-sources";
import { scopeOf, type Owner, type Performance } from "./route-experience";
import type { Move } from "./route-policy";

export type Window = 1 | 14;
export type Pending = { owner: Owner; origin: number; through: number; move: Move };
export type Log = Pending & { day: number; event: "formed" | "used" | "expired" | "inactive" | "resolved" };

// One queue per arm and replay. No free text, future agenda or learned
// preference can create an intention. Bind the four recordings at the actual
// opening, once, and keep their original speakers and relationship roles.
export function memory(window: Window) {
  const pending = new Map<string, Pending>();
  const log: Log[] = [];
  const opened = new Set<string>();
  function form(act: Performance) {
    const { actor, partner, concern, role, kind, day } = act;
    const owner = { actor, partner, concern, role, kind };
    const id = scopeOf(owner);
    if (opened.has(id)) throw Error("Repeated opening");
    const move = recorded(owner, 1);
    if (!move) throw Error("Missing recorded intention");
    const item = { owner, origin: day, through: day + window, move };
    pending.set(id, item);
    opened.add(id);
    log.push({ ...item, day, event: "formed" });
  }
  function finish(item: Pending, day: number, event: Exclude<Log["event"],"formed">) {
    pending.delete(scopeOf(item.owner));
    log.push({ ...item, day, event });
  }
  // Tick even on a day with no meeting. A temporary hold, another priority
  // or excess stress can block a turn without resolving the concern.
  function tick(day: number, active: (owner: Owner) => boolean) {
    for (const item of pending.values()) {
      if (day > item.through) finish(item, day, "expired");
      else if (!active(item.owner)) finish(item, day, "inactive");
    }
  }
  function resolve(kind: Owner["kind"], a: string, b: string, day: number) {
    for (const item of pending.values()) {
      const { owner } = item;
      if (owner.kind === kind && ((owner.actor === a && owner.partner === b) ||
          (owner.actor === b && owner.partner === a))) finish(item, day, "resolved");
    }
  }
  function take(owner: Owner, day: number, eligible: boolean) {
    const item = pending.get(scopeOf(owner));
    if (!item || day <= item.origin || !eligible) return;
    if (day > item.through) { finish(item, day, "expired"); return; }
    finish(item, day, "used");
    return item;
  }
  return { form, take, resolve, tick, log };
}
