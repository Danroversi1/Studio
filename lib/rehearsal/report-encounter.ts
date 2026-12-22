import { witnesses } from "./contacts";
import type { Run, Seed } from "./types";

export type ReportSelection = { requester: string; partner: string; report: string; day: number };
export type ReportEncounter = ReportSelection & { requesterConcern: string; partnerConcern: string };

function validDate(value: string | null): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0, 10) === value;
}

function only<T>(rows: T[]) {
  return rows.length === 1 ? rows[0] : undefined;
}

// Offline routing for an already shared public report. Bind each person's
// own local concern for the simulator. Never put these IDs or the participants'
// private questions, priorities or beliefs in a message to the other person.
export function reportEncounter(
  seed: Seed,
  path: Run,
  { requester, partner, report, day }: ReportSelection,
): ReportEncounter | undefined {
  if (
    requester === partner ||
    ![requester, partner, report].every((id) => id?.trim()) ||
    !Number.isSafeInteger(day) ||
    day < seed.day ||
    !validDate(seed.today)
  )
    return;

  function bind(actor: string, seen: number) {
    if (!Number.isSafeInteger(seen) || seen < seed.day || seen < day - 1 || seen > day) return;
    const person = only(seed.actors.filter((a) => a.id === actor));
    const source = only(path.steps.filter((s) => s.actor === actor && s.day === seen));
    const exposure = only(seed.exposures.filter((e) => e.actor === actor && e.day === seen));
    const cue = source?.cue;
    if (
      !person ||
      !exposure?.coverage ||
      !validDate(exposure.through) ||
      source?.through !== exposure.through ||
      exposure.through > seed.today ||
      cue?.type !== "Report" ||
      cue.id !== report ||
      !validDate(cue.date) ||
      cue.date > exposure.through
    )
      return;
    const original = only(exposure.cues.filter((c) => c.id === report));
    if (
      original?.type !== "Report" ||
      original.date !== cue.date ||
      original.concern !== cue.concern ||
      original.subject !== cue.subject ||
      original.title !== cue.title
    )
      return;

    const concern = only(person.concerns.filter((c) => c.id === cue.concern));
    const goal = only(path.steps.filter((s) => s.actor === actor && s.day === day))?.goal;
    if (
      !concern ||
      !goal ||
      !concern.id.trim() ||
      goal.concern !== concern.id ||
      !(concern.intensity - (day - seed.day) * concern.fade > 0) ||
      goal.tactic === "pause"
    )
      return;
    // No inference from private prose. Unknown permission for new evidence
    // is not permission to share it. Only the common version is in scope.
    if ([concern.sharing, goal.sharing].some((rule) => rule && rule.shareable !== "yes")) return;
    return { cue, tactic: goal.tactic };
  }

  const lead = bind(requester, day);
  if (lead?.tactic !== "verify") return;
  const scene = only(
    path.scenes.filter(
      (s) =>
        s.day === day &&
        ((s.left === requester && s.right === partner) || (s.right === requester && s.left === partner)),
    ),
  );
  if (!scene) return;
  const other = only(scene.readings.filter((r) => r.observer === partner && r.target === requester));
  const own = only(scene.readings.filter((r) => r.observer === requester && r.target === partner));
  if (other?.sourceDay == null || own?.sourceDay !== day) return;
  const peer = bind(partner, other.sourceDay);
  if (
    !peer ||
    own.observed !== peer.tactic ||
    other.observed !== lead.tactic ||
    peer.cue.date !== lead.cue.date ||
    peer.cue.title !== lead.cue.title ||
    peer.cue.subject !== lead.cue.subject
  )
    return;
  const request = {
    id: JSON.stringify(["request", requester, day, report]),
    actor: requester,
    day,
    subject: report,
  };
  if (witnesses(path, request).candidates.get(partner) !== peer.cue.concern) return;
  return {
    requester,
    partner,
    report,
    day,
    requesterConcern: lead.cue.concern,
    partnerConcern: peer.cue.concern,
  };
}
