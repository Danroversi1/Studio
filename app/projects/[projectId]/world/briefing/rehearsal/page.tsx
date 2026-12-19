import Link from "next/link";
import { notFound } from "next/navigation";
import { getProjectShell } from "@/lib/data";
import { loadSeed } from "./data";
import { Lab } from "./lab";

export default async function Rehearsal({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const shell = await getProjectShell(projectId);
  if (!shell?.caps.member || !shell.caps.can_review || !shell.caps.can_approve_canonical) notFound();
  const seed = await loadSeed(projectId).catch(() => null);
  return (
    <div className="mx-auto grid max-w-5xl gap-5">
      <header className="grid gap-2">
        <Link href={"/projects/" + projectId + "/world/briefing"} className="link-accent w-fit">
          ← Daily briefing
        </Link>
        <p className="eyebrow">{shell.project.name} · Director only · Outside canon</p>
        <h1 className="display text-4xl sm:text-5xl">30-day rehearsal</h1>
        <p className="max-w-2xl text-soft">
          Explore what the cast might do if they encountered the material available to them. This rehearsal
          uses rules, makes no AI calls and saves nothing. The film stays on its open day.
        </p>
      </header>
      {!seed ? (
        <p role="alert" className="panel p-5">
          The rehearsal couldn’t load all its inputs. Reload to check the latest open day.
        </p>
      ) : !seed.actors.length ? (
        <p className="panel p-5">
          Add a tracked protagonist, antagonist or supporting character to rehearse.
        </p>
      ) : (
        <Lab key={projectId + "-" + seed.day} seed={seed} />
      )}
    </div>
  );
}
