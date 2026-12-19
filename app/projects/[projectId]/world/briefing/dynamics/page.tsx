import Link from "next/link";
import { notFound } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { byRole, roleOf } from "@/lib/characters/roles";
import { isTracked } from "@/lib/sim/rules";
import { Panel } from "./panel";

export default async function Dynamics({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<{ character?: string }>;
}) {
  const { projectId } = await params;
  const { character } = await searchParams;
  const db = await supabaseServer();
  const { data: caps } = await db.rpc("my_project_capabilities", { p_project: projectId });
  if (!caps?.member || !caps.can_review || !caps.can_approve_canonical) notFound();
  const [people, settings] = await Promise.all([
    db
      .from("entities")
      .select("id,name,metadata")
      .eq("project_id", projectId)
      .eq("kind", "character")
      .is("archived_at", null)
      .neq("status", "archived")
      .order("name"),
    db.from("sim_settings").select("clock_day").eq("project_id", projectId).maybeSingle(),
  ]);
  const base = "/projects/" + projectId + "/world/briefing";
  if (!people.data || people.data.length >= 1000 || settings.error)
    return (
      <p role="alert">
        Couldn’t load the full cast or story day. <Link href={base}>Return to briefing</Link>
      </p>
    );
  const day = (settings.data?.clock_day ?? 0) + 1;
  const cast = byRole(
    people.data
      .map((p) => ({ id: String(p.id), name: String(p.name), role: roleOf(p.metadata) }))
      .filter((p) => isTracked(p.role)),
  );
  const current = character ? cast.find((c) => c.id === character) : cast[0];
  const review =
    current &&
    (await db.rpc("emotion_review", { p_project: projectId, p_character: current.id, p_day: day }));
  return (
    <main className="mx-auto grid max-w-3xl gap-5 break-words">
      <Link href={base} className="text-accent text-sm">
        ← Daily briefing
      </Link>
      <header className="grid gap-2">
        <p className="eyebrow">Director only · Day {day}</p>
        <h1 className="display text-4xl">Emotional dynamics</h1>
        <p className="text-muted">
          Choose one response for the open day. Check the impact on the performance before you approve a
          change.
        </p>
      </header>
      <Link prefetch={false} className="text-accent text-sm" href={base + "/dynamics/cast"}>
        Compare the cast and approve quiet days →
      </Link>
      <nav aria-label="Tracked cast" className="flex flex-wrap gap-2">
        {cast.map((c) => (
          <Link
            key={c.id}
            prefetch={false}
            aria-current={current === c ? "page" : undefined}
            className={"btn " + (current === c ? "btn-primary" : "")}
            href={base + "/dynamics?character=" + c.id}
          >
            {c.name}
          </Link>
        ))}
      </nav>
      {!current ? (
        <p>Select a tracked protagonist, antagonist or supporting character.</p>
      ) : review?.data ? (
        <Panel
          key={
            current.id +
            "-" +
            day +
            "-" +
            (review.data.id ?? review.data.preview.revision) +
            "-" +
            review.data.profile.version
          }
          project={projectId}
          initial={review.data}
        />
      ) : (
        <p role="alert">
          Emotional review is unavailable. Check the database migration and reload the briefing.
        </p>
      )}
    </main>
  );
}
