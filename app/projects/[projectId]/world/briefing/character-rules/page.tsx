import Link from "next/link";
import { notFound } from "next/navigation";
import { getProjectShell } from "@/lib/data";
import { supabaseServer } from "@/lib/supabase/server";
import { firstDraft, reviewState, type RuleVersion } from "@/lib/characters/rule-review";
import { byRole, roleOf } from "@/lib/characters/roles";
import { RuleCard, StartReview } from "./rule-card";

export default async function CharacterRules({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const shell = await getProjectShell(projectId);
  if (!shell?.caps.member || !shell.caps.can_approve_canonical) notFound();
  const db = await supabaseServer();
  const [clock, source, versions] = await Promise.all([
    db.from("sim_settings").select("clock_day").eq("project_id", projectId).maybeSingle(),
    db.from("character_profiles").select("project_id,entity_id,version,confirmed").eq("project_id", projectId),
    db.from("current_character_rules").select("project_id,character_id,revision,profile_version,day,status,rules,knowledge")
      .eq("project_id", projectId),
  ]);
  const base = "/projects/" + projectId;
  const day = (clock.data?.clock_day ?? 0) + 1;
  const history = (versions.data ?? []) as RuleVersion[];
  const failed = clock.error || source.error || versions.error;
  const cards = byRole(shell.entities.flatMap(e => {
    const latest = history.find(row => row.character_id === e.id);
    const profile = source.data?.find(row => row.entity_id === e.id);
    if (e.kind !== "character" || !latest || !profile) return [];
    return [{ id: e.id, name: e.name, role: roleOf(e.metadata), latest, version: Number(profile.version) }];
  }));
  const available = byRole(shell.entities.flatMap(e => {
    if (e.kind !== "character" || e.status === "archived") return [];
    const draft = firstDraft(projectId, e.id, day, source.data ?? [], history);
    return draft ? [{ ...draft, name: e.name, role: roleOf(e.metadata) }] : [];
  }));
  const approved = cards.filter(c => reviewState(c.latest, c.version, day) === "approved").length;
  return (
    <div className="mx-auto grid max-w-5xl gap-6">
      <header className="grid gap-2">
        <Link href={base + "/world/briefing"} className="link-accent w-fit">← Daily briefing</Link>
        <p className="eyebrow">{shell.project.name} · Director only</p>
        <h1 className="display text-4xl sm:text-5xl">Character rules</h1>
        <p className="max-w-2xl text-soft">Review how each character behaves and what they know. Approval saves a private
          reference for that character. The current rehearsal, story and shared profiles stay unchanged.</p>
      </header>
      {failed ? <p role="alert">The complete review couldn’t load. Reload before making a decision.</p>
        : <>
          {!!available.length && <StartReview key={projectId} options={available} />}
          {!cards.length && !available.length && <p className="panel p-5">Save facts in a character profile to start a review.</p>}
          {!!cards.length && (
          <nav aria-label="Characters in review" className="flex flex-wrap items-center gap-4 border-y border-line py-4 text-sm">
            <span className="mr-auto font-medium">Day {day} · {approved} of {cards.length} approved</span>
            {cards.map(c => <a className="link-accent" key={c.id} href={"#character-" + c.id}>{c.name}</a>)}
          </nav>)}
          {cards.map(c => <RuleCard key={c.id} name={c.name} row={c.latest} profileVersion={c.version} day={day} />)}
        </>}
    </div>
  );
}
