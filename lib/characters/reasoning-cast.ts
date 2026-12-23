import { bound, isTracked } from "../sim/rules";
import { byRole, roleOf } from "./roles";
import type { FrameRow } from "../rehearsal/frames";
import type { ApprovedStanding, ReasoningPerson } from "./reasoning-types";

type Member = { id: string; project_id: string; name: string; metadata: Record<string, unknown> | null };
export type Approval = {
  project_id: string; character_id: string; revision: number; day: number; status: string;
  rules: string[]; knows: string | null; suspects: string | null;
};
type Start = { project_id: string; character_id: string; start_stress: number };
export type Change = { project_id: string; character_id: string; day: number; d_stress: number };

// The director-only view handles current profile matching. Never send raw
// approval records, untracked mood scores or a future ledger entry to the desk.
export function reasoningCast(project: string, day: number, members: Member[], approvals: Approval[],
  starts: Start[], changes: Change[], frames: FrameRow[] = []): ReasoningPerson[] {
  const roster = byRole(members.filter(m => m.project_id === project).map(m => ({ ...m, role: roleOf(m.metadata) })));
  return roster.flatMap(({ id, name, role }) => {
    const mine = (row: { project_id: string; character_id: string }) =>
      row.project_id === project && row.character_id === id;
    const rows = approvals.filter(mine);
    const rule = rows[0];
    if (rows.length !== 1 || rule.status !== "approved" || rule.day > day || rule.day < 1) return [];
    const initial = starts.find(mine)?.start_stress ?? 0;
    const stress = isTracked(role) ? bound(changes.filter(c => mine(c) && c.day <= day)
      .reduce((sum, c) => sum + c.d_stress, initial)) : null;
    // Only the speaker’s own outlook and the shared standing leave the view.
    // Never copy saved free text or the partner’s policy into the draft.
    const relationships: ApprovedStanding[] = [];
    for (const frame of frames) {
      if (frame.project_id !== project || (frame.hub_id !== id && frame.other_id !== id)) continue;
      const hub = frame.hub_id === id;
      if ((hub ? frame.hub_revision : frame.other_revision) !== rule.revision ||
          !["research", "home"].includes(frame.kind)) throw Error("Reload the current relationships.");
      relationships.push({
        partner: hub ? frame.other_id : frame.hub_id, revision: frame.revision,
        standing: frame.kind === "research" ? "peer" : "shared",
        outlook: frame.policy[hub ? "hub" : "other"].outlook,
      });
    }
    return [{ project, id, name, revision: rule.revision, rules: [...rule.rules], stress, relationships,
      knowledge: { knows: rule.knows ?? "", suspects: rule.suspects ?? "", misbeliefs: "", conceals: "", unknown: "" } }];
  });
}
