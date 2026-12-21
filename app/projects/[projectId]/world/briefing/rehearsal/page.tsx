import Link from "next/link";
import { notFound } from "next/navigation";
import { getProjectShell } from "@/lib/data";
import { directorReadings } from "@/lib/rehearsal/consequence-page";
import { READINGS } from "@/lib/rehearsal/director-beats";
import { loadReview } from "./data";
import { Lab } from "./lab";

export default async function Rehearsal({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const shell = await getProjectShell(projectId);
  if (!shell?.caps.member || !shell.caps.can_review || !shell.caps.can_approve_canonical) notFound();
  const review = await loadReview(projectId).catch(() => null);
  return (
    <div className="mx-auto grid max-w-5xl gap-5">
      <header className="grid gap-2">
        <Link href={"/projects/" + projectId + "/world/briefing"} className="link-accent w-fit">
          ← Daily briefing
        </Link>
        <p className="eyebrow">{shell.project.name} · Director only · Outside canon</p>
        <h1 className="display text-4xl sm:text-5xl">30-day rehearsal</h1>
        <p className="max-w-2xl text-soft">
          Explore what the cast might do if they encountered the material available to them. Browsing and
          replaying use no AI. Optional report comparisons and personal readings use the film budget only when
          requested. The film stays on its open day.
        </p>
      </header>
      {!review ? (
        <p role="alert" className="panel p-5">
          The rehearsal couldn’t load all its inputs. Reload to check the latest open day.
        </p>
      ) : !review.seed.actors.length ? (
        <p className="panel p-5">
          Add a tracked protagonist, antagonist or supporting character to rehearse.
        </p>
      ) : (
        <Lab
          key={projectId + "-" + review.seed.day}
          seed={review.seed}
          saved={review.saved?.current ?? null}
          project={projectId}
          pages={review.batches.map((b) => b.page)}
          readings={directorReadings(projectId, review.seed).map((j) => j.page)}
        />
      )}
      {!!review?.saved?.past.length && (
        <details className="panel grid min-w-0 gap-3 p-5 text-sm">
          <summary className="cursor-pointer font-medium">Director events from earlier rehearsals</summary>
          <p className="help">Fiction · Recent opening days. These events stay outside the current run.</p>
          {review.saved.past.map(set => (
            <details key={set.start_day}>
              <summary className="cursor-pointer">Rehearsal starting on Day {set.start_day}</summary>
              {set.beats.map(b => (
                <div key={b.id} className="my-3 break-words border-l-2 border-brand pl-3">
                  <p>Day {b.day} · {b.text}</p>
                  {b.actors.map(id => {
                    const link = b.links?.find(l => l.actor === id);
                    const actor = review.seed.actors.find(a => a.id === id);
                    return <p className="help" key={id}>{actor?.name ?? "Former cast member"} · {link
                      ? [READINGS[link.reading], link.detail].filter(Boolean).join(" · ") : "General pressure"}</p>;
                  })}
                </div>
              ))}
            </details>
          ))}
        </details>
      )}
    </div>
  );
}
