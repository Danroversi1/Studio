import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { byRole } from "@/lib/characters/roles";
import type { CastRow } from "@/lib/characters/cast-review";
import { readCastContext } from "@/lib/characters/cast-context";
import { readBackdrop } from "@/lib/society/backdrop-data";
import { Society } from "./society";
import { Board } from "./board";

async function PublicMood({
  db,
  project,
  day,
  rows,
}: {
  db: Awaited<ReturnType<typeof supabaseServer>>;
  project: string;
  day: number;
  rows: CastRow[];
}) {
  try {
    const data = await readBackdrop(db, project, day);
    if (!data) return <p className="help">Society’s mood needs a Day 1 date on the knowledge timeline.</p>;
    if (!data.regions.length)
      return (
        <Link className="link-accent" href={"/projects/" + project + "/world#society"}>
          Choose regions in Society’s mood to compare the cast →
        </Link>
      );
    const cast = await readCastContext(db, project, day, rows).catch(() => null);
    return <Society data={data} cast={cast} />;
  } catch {
    return <p className="help">Society’s mood couldn’t load. You can still review the cast.</p>;
  }
}

export default async function CastReview({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const db = await supabaseServer();
  const { data: caps } = await db.rpc("my_project_capabilities", { p_project: projectId });
  if (!caps?.member || !caps.can_review || !caps.can_approve_canonical) notFound();
  const { data, error } = await db.rpc("emotion_cast", { p_project: projectId });
  const base = "/projects/" + projectId + "/world/briefing";
  const available = !error && Number.isInteger(data?.day) && Array.isArray(data?.rows);
  const rows = available ? byRole<CastRow>(data.rows) : [];
  return (
    <div className="mx-auto grid max-w-5xl gap-5">
      <nav className="flex flex-wrap justify-between gap-2 text-sm text-accent">
        <Link href={base}>← Daily briefing</Link>
        <Link href={base + "/dynamics"}>Emotional dynamics →</Link>
      </nav>
      <header className="grid gap-2">
        <p className="eyebrow">Director only {available && "· Day " + data.day}</p>
        <h1 className="display text-4xl sm:text-5xl">Daily cast review</h1>
        <p className="max-w-2xl text-muted">
          Compare how the cast would feel after a quiet day. Open a character to direct a reaction or a
          trusted exchange instead.
        </p>
      </header>
      {!available ? (
        <p role="alert">
          The cast review couldn’t load. Use Emotional dynamics to review one character at a time.
        </p>
      ) : rows.length ? (
        <>
          <Suspense
            key={"society-" + projectId + "-" + data.day}
            fallback={<p className="help">Loading society’s mood…</p>}
          >
            <PublicMood db={db} project={projectId} day={data.day} rows={rows} />
          </Suspense>
          <Board key={projectId + "-" + data.day} project={projectId} day={data.day} rows={rows} />
        </>
      ) : (
        <p className="panel p-5">
          Choose a protagonist, antagonist or supporting character in the cast to start tracking scores.
        </p>
      )}
    </div>
  );
}
