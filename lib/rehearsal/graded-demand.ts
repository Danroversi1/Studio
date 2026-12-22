import type { Run } from "./types";

export type Estimate = {
  doubt: number;
  need: number;
  repeated: number;
  draw: number;
};

export function supportBefore(path: Run, reader: string, partner: string, day: number) {
  const asked = new Set(
    path.scenes
      .filter(
        (s) =>
          s.day < day &&
          s.readings.some((r) => r.observer === reader && r.target === partner && r.observed === "consult"),
      )
      .map((s) => s.day),
  );
  const example = path.steps.some(
    (s) =>
      s.actor === reader &&
      s.day < day &&
      s.viewChanges?.some((c) => c.kind === "example" && c.partner === partner && c.day === s.day),
  );
  return { example, asked };
}

// Only the reader's own record of distinct delivered demands. Repair clears
// exposure through the demand it actually addressed. A replay adds no weight.
export function priorPressure(path: Run, reader: string, partner: string, day: number, fade: boolean) {
  const dates = new Map<string, number>();
  let cleared = 0;
  for (const s of path.steps) {
    if (s.actor !== reader || s.day >= day) continue;
    for (const item of s.receptions ?? []) {
      if (item.partner !== partner || item.day !== s.day) continue;
      if (item.kind === "demand") dates.set(item.request, Math.min(dates.get(item.request) ?? day, s.day));
      else if (item.accepted && item.originalDay < item.day) cleared = Math.max(cleared, item.originalDay);
    }
  }
  let remaining = 1;
  for (const date of dates.values()) {
    if (date > cleared) remaining *= 1 - 0.5 * (fade ? 2 ** ((date - day) / 14) : 1);
  }
  return 1 - remaining;
}

// These are fictional probabilities, not labels for the other person's intent.
// A is the existing pre-strain alertness and already incorporates happiness.
export function readingOdds(alert: number, repeated: number, trust: number | null, evidence: boolean) {
  if (
    ![alert, repeated].every((v) => Number.isFinite(v) && v >= 0 && v <= 1) ||
    (trust !== null && (!Number.isFinite(trust) || trust < 0 || trust > 100))
  )
    throw Error("Invalid demand context");
  const reservations = trust === null ? 0 : Math.max(0, (50 - trust) / 50);
  const support = evidence ? 1 : trust === null ? 0 : Math.max(0, (trust - 50) / 50);
  const raw = 0.05 + 0.6 * alert + 0.2 * repeated + 0.1 * reservations - 0.1 * support;
  const doubt = Math.min(0.92, Math.max(0.02, raw));
  return { doubt, need: (1 - doubt) * (1 - alert) * support, repeated };
}

export function interpretDraw(estimate: Estimate) {
  const { draw, doubt, need } = estimate;
  if (!(draw >= 0 && draw < 1)) throw Error("Invalid demand draw");
  if (draw < doubt)
    return { reading: "doubted" as const, reason: "I wonder if they doubt my work.", estimate };
  if (draw >= 1 - need)
    return { reading: "needed" as const, reason: "They may be counting on my help.", estimate };
  return { reading: "open" as const, reason: "I cannot tell what is behind the urgency.", estimate };
}

export type Overture = "ack" | "gentle" | "apology";
const base = { ack: 0.3, gentle: 0.5, apology: 0.7 };

// Fictional chances of letting the pressure go. No imputed trust rating.
export function repairChance(kind: Overture, alert: number, trust: number | null) {
  if (!Object.hasOwn(base, kind) || !Number.isFinite(alert) || alert < 0 || alert > 1 ||
      (trust !== null && (!Number.isFinite(trust) || trust < 0 || trust > 100)))
    throw Error("Invalid repair context");
  return base[kind] + 0.15 * (1 - 2 * alert) + (trust === null ? 0 : 0.002 * (trust - 50));
}
