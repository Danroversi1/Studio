import { realDateOf } from "../knowledge/timeline";
import { currentLink, type Contract, type LinkRow, type Stake } from "./market-stakes";
import type { Point } from "./sources";

export const topics = {
  claim: "AGI announcement",
  oversight: "Oversight",
  discovery: "Research claim",
  review: "Independent recognition",
  autonomy: "Autonomy",
  breach: "Containment incident",
  other: "Outside comparisons",
};
export type Topic = keyof typeof topics;
// Suggest a topic only. A saved assignment takes precedence.
// An announcement, an external assessment and an incident have different meanings.
export function classify(question: string): Topic {
  const q = question.toLowerCase();
  if (/announces? it has achieved agi/.test(q)) return "claim";
  if (/independent ai safety audits become|enacts ai safety bill/.test(q)) return "oversight";
  if (/ai lab announces? .*solution/.test(q)) return "discovery";
  if (/cmi declare .*solved/.test(q)) return "review";
  if (/announce recursive self-improvement/.test(q)) return "autonomy";
  if (/reports? another ai sandbox escape/.test(q)) return "breach";
  return "other";
}
export const prompts = {
  race: {
    title: "Acceleration vs. oversight",
    left: "claim",
    right: "oversight",
    pattern: "AGI claims rise as oversight falls",
    caution: "An announcement cannot establish AGI. A law may still leave gaps in oversight.",
    cue: "A rival offers to demonstrate a system tomorrow. The independent reviewer needs another week. Do you sign off on a public demonstration tonight, insist on a closed test, or walk away?",
    reverse:
      "The reviewer offers one slot tonight if the team postpones its announcement. Who has the authority to accept, and what could the delay cost?",
  },
  evidence: {
    title: "Claims vs. evidence",
    left: "discovery",
    right: "review",
    pattern: "Lab claims rise as independent recognition falls",
    caution: "The problems and deadlines may differ. Recognition alone says nothing about AI authorship.",
    cue: "A lab wants your name on a breakthrough announcement. The independent team has reproduced only part of the result. What wording, if any, will you sign before the embargo lifts?",
    reverse:
      "An independent panel accepts the result but cannot verify how it was produced. Before the press conference, decide who gets credit and what evidence must be released.",
  },
  control: {
    title: "Autonomy vs. control",
    left: "autonomy",
    right: "breach",
    pattern: "Self-improvement claims and escape reports both rise",
    caution: "These reports can rise together. Neither establishes loss of human control or a causal link.",
    cue: "A system proposes a change to its own code. An unexplained action appears in the access log. The next run starts in ten minutes. Who gets the stop button, and what warrants using it?",
    reverse:
      "A test ends without an incident, but the team cannot explain why the system stopped. Decide whether to cut the next round of monitoring to save the project.",
  },
} as const;
export type Theme = keyof typeof prompts;
export const themes = Object.keys(prompts) as Theme[];
type Desk = { markets: Contract[]; links: LinkRow[]; stakes: Stake[]; day: number };
export type Sample = Point & { series_id: string };
export type SavedTopic = { series_id: string; question: string; deadline: string; topic: Topic };
export function settingsError(error: { code: string; message: string }) {
  if (error.code === "23514") return "Invalid market topic. Choose a listed topic or Auto and save again.";
  if (error.message === "Check exercises")
    return "Enable at least one exercise in Ticker → Observatory settings before saving a topic.";
  if (error.message === "Settings changed" || error.message === "Market changed")
    return "Settings or market terms changed. Reload before saving.";
  return "Couldn’t save. Check your director access and reload.";
}

// Compare calendar days in UTC. A year alone includes the whole year.
export function withinDeadline(raw: string, through: string) {
  const value = raw.trim();
  if (!value) return true;
  const stamp = /^\d{4}$/.test(value) ? value + "-12-31" : value;
  const zoned = /(?:Z|[+-]\d{2}:?\d{2}|UTC|GMT)$/i.test(stamp);
  const time = Date.parse(
    zoned ? stamp : /^\d{4}-\d\d-\d\d(?:T|$)/.test(stamp) ? stamp + "Z" : stamp + " UTC",
  );
  return Number.isFinite(time) && time >= Date.parse(through + "T00:00:00Z");
}

export function watch(desk: Desk, points: Sample[], through: string, saved: SavedTopic[] = []) {
  return desk.markets
    .filter((m) => m.local && !m.paused && withinDeadline(m.deadline, through))
    .map((m) => {
      const assignment = saved.find((s) => s.series_id === m.id);
      const stale =
        !!assignment && (assignment.question !== m.question || assignment.deadline !== m.deadline);
      const suggested = classify(m.question);
      const topic: Topic = stale ? "other" : (assignment?.topic ?? suggested);
      const interests = desk.links.flatMap((l) => {
        const s = desk.stakes.find((x) => x.id === l.stake_id);
        if (!s || !currentLink(l, m, s, desk.day) || !Number.isFinite(s.weight) || Math.abs(s.weight) > 100)
          return [];
        return [{ ...s, relation: l.relation }];
      });
      const values = points.filter(
        (p) =>
          p.series_id === m.id &&
          p.day <= through &&
          Number.isFinite(p.value) &&
          p.value >= 0 &&
          p.value <= 100,
      );
      return {
        id: m.id,
        question: m.question,
        url: m.url,
        adapter: m.adapter,
        deadline: m.deadline,
        topic,
        suggested,
        saved: assignment?.topic,
        stale,
        interests,
        values: values.map(({ day, value }) => ({ day, value })),
      };
    });
}
export type Watch = ReturnType<typeof watch>[number];
export function measure(m: Watch, through: string, days: 1 | 7) {
  const before = m.values.find((p) => p.day === realDateOf(1 - days, through))?.value;
  const after = m.values.find((p) => p.day === through)?.value;
  const delta = before == null || after == null ? null : Math.round((after - before) * 10) / 10;
  return { ...m, before, after, delta };
}
export type Measured = ReturnType<typeof measure>;
export function compare(theme: Theme, rows: Measured[]) {
  const spec = prompts[theme];
  const left = rows.filter((m) => m.topic === spec.left),
    right = rows.filter((m) => m.topic === spec.right);
  const pairs = left.flatMap((a) =>
    right.map((b) => {
      const x = a.delta,
        y = b.delta;
      const strength =
        x == null || y == null
          ? null
          : Math.sign(x) * Math.sign(y) === (theme === "control" ? 1 : -1)
            ? Math.min(Math.abs(x), Math.abs(y))
            : 0;
      const direction = strength != null && strength >= 1 ? (x! > 0 ? "forward" : "reverse") : null;
      return { a, b, strength, direction };
    }),
  );
  // Rank by the weaker leg so a large move cannot mask a flat or missing one.
  pairs.sort(
    (a, b) =>
      (b.strength ?? -1) - (a.strength ?? -1) || a.a.id.localeCompare(b.a.id) || a.b.id.localeCompare(b.b.id),
  );
  return { theme, left, right, pairs, signal: pairs[0]?.strength ?? -1 };
}

export function enabledExercise(enabled: Theme[] | undefined, requested: unknown) {
  return enabled?.find((t) => t === requested);
}
export function rehearsal(theme: Theme, reverse: boolean) {
  return reverse ? prompts[theme].reverse : prompts[theme].cue;
}

// Optional directing questions, never assertions about a character or part of the shared cue.
export function privateAngle(theme: Theme, stake: Pick<Stake, "body" | "weight">) {
  const text = stake.body.toLowerCase();
  if (theme === "race") {
    if (stake.weight < 0 && /competing|competitor|rival/.test(text))
      return "Would waiting hand the lead to a less careful rival? What safeguard would make moving first defensible?";
    if (stake.weight < 0 && /oversight|supervision/.test(text))
      return "If the demonstration goes ahead, who can still stop the release? Demand a name before signing.";
    if (stake.weight > 0 && /evaluat|verif|audit/.test(text))
      return "Which evidence would change the decision tonight? Ask for access to the raw results.";
  }
  if (theme === "control" && /control|contain/.test(text)) {
    if (stake.weight < 0)
      return "What would make shutting down the run worth losing the evidence it could produce?";
    if (stake.weight > 0)
      return "Could an independent observer repeat the stop test? Ask to see it before anyone restarts.";
  }
  if (theme === "evidence" && stake.weight > 0 && /verif|evidence|research/.test(text))
    return "Would publishing a partial result invite scrutiny or undermine the independent review?";
  return stake.weight === 0
    ? "What new fact would force a choice?"
    : stake.weight > 0
      ? "What concession would bring this outcome closer?"
      : "What would this person risk to prevent that outcome?";
}
