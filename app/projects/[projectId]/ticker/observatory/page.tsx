import Link from "next/link";
import { notFound } from "next/navigation";
import { getProjectShell } from "@/lib/data";
import { openObservatory } from "../../market-actions";
import { Observatory } from "@/components/ticker/observatory";
export default async function ObservatoryPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const shell = await getProjectShell(projectId);
  if (!shell?.caps.member || !shell.caps.can_review || !shell.caps.can_approve_canonical) notFound();
  const data = await openObservatory(projectId).catch(() => undefined);
  if (data === null) notFound();
  return (
    <main className="mx-auto max-w-6xl space-y-5">
      <Link className="link-accent" href={`/projects/${projectId}/ticker`}>
        ← Ticker
      </Link>
      <header className="space-y-2">
        <p className="eyebrow">{shell.project.name} · Director only</p>
        <h1 className="display text-4xl sm:text-5xl">Observatory</h1>
        <p className="text-muted max-w-3xl">
          Compare changes in Yes prices and explore what they could mean for a scene. Markets reflect
          expectations. They cannot establish events, causes or who knew what.
        </p>
      </header>
      {data ? (
        <Observatory key={projectId} project={projectId} data={data} />
      ) : (
        <p role="alert">Couldn’t read the watchlist. Check director access and reload.</p>
      )}
    </main>
  );
}
