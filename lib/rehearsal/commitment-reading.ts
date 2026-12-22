// The scenario maps a commitment to the cost of waiting or of acting.
// Never infer this mapping from a name, a job title or a market move.
export type Commitment = {
  film: string;
  actor: string;
  source: string;
  day: number;
  weight: number; // 0 retires the source until a later update
  threat: "delay" | "action" | "unmapped";
};
type Threat = "delay" | "action" | "neutral";
type Focus = { threat: Threat; sources: string[]; weight: number };
const id = (s: string) => typeof s === "string" && !!s && s.trim() === s;
const dated = (d: number) => Number.isSafeInteger(d) && d > 0;
const bounded = (x: number, max = 1) => Number.isFinite(x) && x >= 0 && x <= max;

export function focusAt(
  scope: { film: string; actor: string; day: number },
  rows: readonly Commitment[],
): Focus {
  if (!id(scope.film) || !id(scope.actor) || !dated(scope.day)) throw Error("Invalid focus scope");
  const earlier = rows.filter((r) => r.actor === scope.actor && r.film === scope.film && r.day < scope.day);
  const latest = new Map<string, Commitment>();
  for (const r of earlier.sort((a, b) => a.day - b.day)) {
    if (
      !dated(r.day) ||
      !id(r.source) ||
      !bounded(r.weight, 100) ||
      !["action", "delay", "unmapped"].includes(r.threat) ||
      latest.get(r.source)?.day === r.day
    )
      throw Error("Invalid commitment history");
    latest.set(r.source, r);
  }
  // Rank before interpreting. A higher unmapped commitment never makes a
  // weaker, easier-to-interpret one the deciding consideration.
  const active = [...latest.values()].filter((r) => r.weight > 0);
  const weight = active.reduce((w, r) => Math.max(w, r.weight), 0);
  const top = active.filter((r) => r.weight === weight);
  const first = top[0]?.threat;
  const threat = first && first !== "unmapped" && top.every((r) => r.threat === first) ? first : "neutral";
  return { threat, sources: top.map((r) => r.source).sort(), weight };
}

// Interpret the downside of the proposed act. Past overconfidence can
// reduce the discount to zero, never reverse it or amplify a different worry.
export function perceivedRisk(risk: number, threat: Threat, strain: number, correction: number) {
  if (
    !bounded(risk) ||
    !bounded(strain) ||
    !bounded(correction, 0.35) ||
    !["delay", "action", "neutral"].includes(threat)
  )
    throw Error("Invalid risk reading");
  const shift =
    threat === "delay" ? -risk * (0.35 - correction) : threat === "action" ? (1 - risk) * 0.35 : 0;
  return Math.round((risk + strain * shift) * 1e9) / 1e9;
}
