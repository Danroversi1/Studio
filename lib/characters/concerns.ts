// The ledger records approved levels. Reading it never changes mood, canon or history.
export const actions = {
  open: "Opened",
  reinforce: "Reinforcing evidence",
  counter: "Contradictory evidence",
  resolve: "Resolved",
  reopen: "Reopened",
  withdraw: "Withdraw latest entry",
};
export type Action = keyof typeof actions;
export type Entry = {
  id: string;
  root_id: string;
  day: number;
  seq: number;
  action: Exclude<Action, "withdraw">;
  note: string;
  intensity: number;
  event_id: string | null;
  event_title: string | null;
  event_day: number | null;
  kind: "Fear" | "Aspiration" | null;
  title: string | null;
  settle_when: string | null;
  fade: number | null;
  stake_id: string | null;
  use_in_room: boolean;
  withdrawn_at: string | null;
  withdrawal_reason: string | null;
};
export type Desk = {
  perspectives?: import("./perspectives").PerspectiveDesk | null;
  day: number;
  entries: Entry[];
  stakes: { id: string; body: string }[];
  events: { id: string; day: number; title: string }[];
};
export type Target = { project: string; character: string };
export type Decision = {
  evidence?: string;
  day: number;
  action: Action;
  note: string;
  intensity: number;
  root?: string;
  previous?: string;
  event?: string;
  kind?: string;
  title?: string;
  condition?: string;
  fade?: number;
  stake?: string;
  share?: boolean;
};
export function levelAt(last: Pick<Entry, "intensity" | "day">, fade: number, day: number) {
  return Math.max(0, last.intensity - fade * Math.max(0, day - last.day));
}
export type PerformanceEntry = Pick<
  Entry,
  | "id"
  | "root_id"
  | "seq"
  | "day"
  | "action"
  | "intensity"
  | "kind"
  | "title"
  | "fade"
  | "use_in_room"
  | "withdrawn_at"
>;
export function concernsAt<T extends PerformanceEntry>(entries: T[], day: number) {
  const groups = new Map<string, T[]>();
  for (const e of entries) {
    if (e.day > day || e.withdrawn_at) continue;
    const history = groups.get(e.root_id) ?? [];
    history.push(e);
    groups.set(e.root_id, history);
  }
  const list = [];
  for (const history of groups.values()) {
    history.sort((a, b) => a.day - b.day || a.seq - b.seq);
    const root = history[0],
      last = history[history.length - 1];
    if (root.action !== "open" || root.id !== root.root_id || root.fade === null) continue;
    const intensity = levelAt(last, root.fade, day);
    list.push({ root, last, history, intensity, resolved: last.action === "resolve" });
  }
  return list.sort(
    (a, b) => Number(a.resolved) - Number(b.resolved) || b.intensity - a.intensity || b.last.seq - a.last.seq,
  );
}
export type Concern = ReturnType<typeof concernsAt<Entry>>[number];
export function subtext(entries: PerformanceEntry[], day: number) {
  return concernsAt(entries, day)
    .filter((c) => c.root.use_in_room && !c.resolved && c.intensity > 0)
    .slice(0, 5)
    .map((c) => ({ kind: c.root.kind, subject: c.root.title, intensity: c.intensity }));
}
export function concernError({ code, message }: { code: string; message: string }) {
  if (code === "42501" || code === "PT404") return "Director access is required.";
  if (code === "23505")
    return "This title or event is already recorded. Check the history before adding it again.";
  switch (message) {
    case "Day changed":
    case "Concern changed":
      return "The story day or concern changed. Reload the panel before approving.";
    case "Stake unavailable":
    case "Event unavailable":
      return "That source is no longer available to this character. Reload the panel.";
    case "Repeated evidence":
      return "This evidence is already recorded. Describe the new development.";
    case "Invalid change":
      return "Check the new intensity and whether the concern is resolved.";
    default:
      return "Couldn’t approve this entry. Check your inputs and reload the panel.";
  }
}
