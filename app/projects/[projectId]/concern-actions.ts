"use server";
import { suggestEvidence } from "./evidence-actions";
import { checkedEvidence } from "@/lib/characters/concern-evidence";
import { supabaseServer } from "@/lib/supabase/server";
import { draftReadings } from "@/lib/characters/perspective-drafts";
import { perspectiveDesk } from "@/lib/characters/perspective-data";
import { readConcerns } from "@/lib/characters/concern-data";
import { concernError, type Decision, type Desk, type Target } from "@/lib/characters/concerns";

export async function openConcerns(target: Target): Promise<Desk> {
  const { project, character } = target,
    db = await supabaseServer();
  const [caps, person, clock] = await Promise.all([
    db.rpc("my_project_capabilities", { p_project: project }),
    db
      .from("entities")
      .select("id,name")
      .eq("project_id", project)
      .eq("id", character)
      .eq("kind", "character")
      .is("archived_at", null)
      .neq("status", "archived")
      .single(),
    db.from("sim_settings").select("clock_day").eq("project_id", project).maybeSingle(),
  ]);
  if (!caps.data?.can_approve_canonical || !person.data || clock.error) throw Error("Director required");
  const day = (clock.data?.clock_day ?? 0) + 1;
  const [entries, stakes, changes, perspectives, views] = await Promise.all([
    readConcerns(db, target, day),
    db
      .from("character_beats")
      .select("id,body")
      .eq("project_id", project)
      .eq("character_id", character)
      .eq("kind", "Stake")
      .is("withdrawn_at", null)
      .lte("day", day)
      .order("seq", { ascending: false }),
    db
      .from("sim_state_changes")
      .select("event_id,event_version,day")
      .eq("project_id", project)
      .eq("character_id", character)
      .eq("kind", "event")
      .lte("day", day)
      .order("day", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(100),
    perspectiveDesk(db, target, day),
    db
      .from("relationship_arcs")
      .select("id,speaker,partner,trust,day,seq")
      .eq("project_id", project)
      .eq("speaker", character)
      .lte("day", day)
      .order("day", { ascending: false })
      .order("seq", { ascending: false }),
  ]);
  if (stakes.error || changes.error) throw Error("Sources unavailable");
  const events: Desk["events"] = [];
  if (changes.data.length) {
    const result = await db
      .from("sim_events")
      .select("id,day,approved_version,sim_event_versions(version,data->>title)")
      .eq("project_id", project)
      .eq("status", "approved")
      .lte("day", day)
      .in(
        "id",
        changes.data.map((c) => c.event_id),
      )
      .order("day", { ascending: false });
    if (result.error) throw Error("Events unavailable");
    for (const e of result.data) {
      const v = e.sim_event_versions.find((v) => v.version === e.approved_version);
      if (
        v &&
        changes.data.some(
          (c) => c.event_id === e.id && c.day === e.day && c.event_version === e.approved_version,
        )
      )
        events.push({ id: e.id, day: e.day, title: String(v.title ?? "Approved event") });
    }
  }
  if (perspectives) {
    // If the relationship read fails, still offer the personal reading.
    perspectives.drafts = draftReadings(target, person.data.name, day, entries, perspectives, views.data ?? []);
  }
  return { day, entries, stakes: stakes.data, events, perspectives };
}

export async function approveConcern({ project, character }: Target, d: Decision) {
  const db = await supabaseServer();
  let note = d.note;
  if (d.evidence !== undefined) {
    const stale = "Evidence changed or is unavailable. Check for evidence again before approving.";
    if (!d.root || !d.previous || d.event || !["counter", "reinforce"].includes(d.action)) return stale;
    try {
      const { signals } = await suggestEvidence({ project, character }, d.day, d.root, d.previous);
      const approved = checkedEvidence(signals, d.evidence, d.note);
      if (!approved) return stale;
      note = approved;
    } catch {
      return stale;
    }
  }
  const { error } = await db.rpc("concern_approve", {
    p_project: project,
    p_character: character,
    p_day: d.day,
    p_action: d.action,
    p_note: note,
    p_intensity: d.intensity,
    p_event: d.event || null,
    p_root: d.root ?? null,
    p_previous: d.previous ?? null,
    p_kind: d.kind ?? null,
    p_title: d.title ?? null,
    p_settle_when: d.condition ?? null,
    p_fade: d.fade ?? null,
    p_stake: d.stake || null,
    p_use_in_room: d.share === true,
  });
  return error ? concernError(error) : null;
}
