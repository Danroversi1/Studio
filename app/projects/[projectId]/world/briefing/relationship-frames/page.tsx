import Link from "next/link";
import { notFound } from "next/navigation";
import { getProjectShell } from "@/lib/data";
import { supabaseServer } from "@/lib/supabase/server";
import { frameCast, kinds, sourceProblem, type FrameVersion, type ProfileCue } from "@/lib/characters/frame-review";
import type { ConcernEntry, RuleVersion } from "@/lib/characters/rule-review";
import type { FrameRow } from "@/lib/rehearsal/frames";
import { complete, pages } from "../inputs";
import { FrameCard } from "./frame-card";

async function readFrames(project: string) {
  const db = await supabaseServer();
  const columns = "project_id,kind,revision,hub_id,other_id,hub_revision,other_revision,concern_id,policy";
  const [clock, members, profiles, approvals, latest, compiled] = await Promise.all([
    db.from("sim_settings").select("clock_day").eq("project_id", project).maybeSingle(),
    db.from("entities").select("id,name,metadata").eq("project_id", project)
      .eq("kind", "character").is("archived_at", null).neq("status", "archived"),
    db.from("character_profiles").select("project_id,entity_id,version,expertise:confirmed->>expertise,relationships:confirmed->>relationships")
      .eq("project_id", project),
    db.from("approved_character_rules").select("project_id,character_id,revision,profile_version,day,status,rules,knowledge,moves")
      .eq("project_id", project),
    db.from("current_relationship_frames").select(`${columns},facts,status`).eq("project_id", project),
    db.from("approved_relationship_frames").select(columns).eq("project_id", project),
  ]);
  if (clock.error) throw Error("Story day unavailable");
  const day = (clock.data?.clock_day ?? 0) + 1;
  const entries = await pages<ConcernEntry>((from, to) =>
    db.from("character_concerns")
      .select("project_id,character_id,id,root_id,day,seq,action,intensity,kind,title,settle_when,fade,use_in_room,withdrawn_at")
      .eq("project_id", project).lte("day", day).is("withdrawn_at", null).order("seq").range(from, to)
  );
  return {
    day,
    people: frameCast(project, day, complete(members), complete(profiles) as ProfileCue[],
      complete(approvals) as RuleVersion[], entries),
    versions: (complete(latest) as FrameVersion[]).filter(row => row.project_id === project),
    approved: (complete(compiled) as FrameRow[]).filter(row => row.project_id === project),
  };
}

export default async function RelationshipFrames({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const shell = await getProjectShell(projectId);
  if (!shell?.caps.member || !shell.caps.can_approve_canonical) notFound();
  const data = await readFrames(projectId).catch(() => null);
  const base = "/projects/" + projectId + "/world/briefing";
  const ready = data?.approved.filter(row => !sourceProblem(row, data.people)).length ?? 0;
  return (
    <div className="mx-auto grid max-w-5xl gap-6">
      <header className="grid gap-2">
        <Link href={base} className="link-accent w-fit">← Daily briefing</Link>
        <p className="eyebrow">{shell.project.name} · Director only</p>
        <h1 className="display text-4xl sm:text-5xl">Relationship perspectives</h1>
        <p className="max-w-2xl text-soft">Follow one person from a morning exchange with a research peer to an
          evening commitment at home. Choose a different partner for each scene. Each partner initiates when their selected concern takes priority.</p>
        <p className="max-w-2xl text-sm text-muted">Save a draft for each pair, then review and approve each one.
          A draft keeps the previous approval in place. A change of day alone won’t retire it. Changed profiles,
          new rule approvals or inactive concerns need review. Saved rehearsals stay as they were.</p>
        <nav className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <Link href={base + "/character-rules"} className="link-accent">Character rules</Link>
          <Link prefetch={false} href={base + "/character-reasoning"} className="link-accent">Character reasoning</Link>
          <Link href={base + "/rehearsal"} className="link-accent">Rehearsal</Link>
        </nav>
      </header>
      {!data ? <p role="alert">The complete review couldn’t load. Reload before making a decision.</p> :
        <>
          <section className="grid gap-2 border-y border-line py-4 text-sm">
            <p className="font-medium">Day {data.day} · {ready} of 2 relationships approved with current sources</p>
            {data.people.length < 3 && <p>Approve character rules for three current profiles.
              Protagonists, antagonists and supporting characters can take part. {data.people.length} ready.</p>}
            {data.people.filter(p => p.concerns.length).length < 2 &&
              <p>Check that both partners have an active concern on their character pages.</p>}
            <p>Approval makes a scene possible in a new rehearsal. An active <strong>Hold back</strong> choice in
              Character rules (9.1) takes priority over that partner’s opening.</p>
            <p className="text-muted">Your pair notes stay private. The built-in rehearsal uses the selected pair,
              concern, rule numbers, behaviors, knowledge categories and starting outlooks. Only a separately authorized,
              funded schedule can send an observer’s approved rules, known facts, suspicions and personal context to
              Anthropic. Neither partner gains access to the other conversation.</p>
          </section>
          {kinds.map(kind => <FrameCard key={projectId + kind} project={projectId} kind={kind} people={data.people}
            latest={data.versions.find(row => row.kind === kind)}
            approved={data.approved.find(row => row.kind === kind)}
            counterpart={data.approved.find(row => row.kind !== kind)} />)}
        </>}
    </div>
  );
}
