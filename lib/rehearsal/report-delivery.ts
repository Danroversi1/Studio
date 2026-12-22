// Offline only. Each sender assigns a distinct id to each dispatch, including resends.
export type ReportDispatch = {
  sender: string;
  id: string;
  sent: number;
  visible: boolean;
  to: readonly string[];
  hidden: readonly string[];
};
export type ReportDelivery = { sender: string; id: string; recipient: string; day: number };
export type ObservedReport = { sender: string; id: string; sent: number; day: number; to?: string[] };

const valid = (id: string) => typeof id === "string" && id.length > 0 && id.trim() === id;

export function authorizedReport(dispatch: ReportDispatch, permitted: readonly string[], mayShowNames: boolean) {
  const { sender, id, sent, visible, to, hidden } = dispatch;
  if (
    !valid(sender) ||
    !valid(id) ||
    !Number.isSafeInteger(sent) ||
    sent < 1 ||
    typeof visible !== "boolean" ||
    (visible && mayShowNames !== true) ||
    !Array.isArray(to) ||
    !Array.isArray(hidden) ||
    !Array.isArray(permitted)
  )
    return false;
  const recipients = [...to, ...hidden];
  if (
    !recipients.length ||
    new Set(recipients).size !== recipients.length ||
    recipients.some((r) => !valid(r) || r === sender || !permitted.includes(r))
  )
    return false;

  return true;
}

// Supply the permissions in force at dispatch, and actual arrivals only.
// A copy's visible addresses say nothing about anyone else's delivery.
export function observedReport(
  dispatch: ReportDispatch,
  permitted: readonly string[],
  mayShowNames: boolean,
  deliveries: readonly ReportDelivery[],
  observer: string,
  beforeDay: number,
): ObservedReport | undefined {
  if (!Number.isSafeInteger(beforeDay) || !authorizedReport(dispatch, permitted, mayShowNames)) return;
  const { sender, id, sent, visible, to, hidden } = dispatch;
  if (!to.includes(observer) && !hidden.includes(observer)) return;
  let first = beforeDay;
  for (const event of deliveries) {
    if (
      event.sender === sender &&
      event.id === id &&
      event.recipient === observer &&
      Number.isSafeInteger(event.day) &&
      sent < event.day &&
      event.day < first
    )
      first = event.day;
  }
  if (first < beforeDay) return { sender, id, sent, day: first, ...(visible && { to: [...to] }) };
}
