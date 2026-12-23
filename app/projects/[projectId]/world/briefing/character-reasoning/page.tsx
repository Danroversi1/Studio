import Link from "next/link";
import { notFound } from "next/navigation";
import { getProjectShell } from "@/lib/data";
import { aiConfigured } from "@/lib/ai/configured";
import { loadReasoning } from "./data";
import { ReasoningDesk } from "./reasoning-desk";

export default async function CharacterReasoning({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const shell = await getProjectShell(projectId);
  if (!shell?.caps.member || !shell.caps.can_approve_canonical) notFound();
  const data = await loadReasoning(projectId).catch(() => null);
  const fundedDay = data?.available && aiConfigured() ? data.day : undefined;
  const base = "/projects/" + projectId + "/world/briefing";
  return (
    <div className="mx-auto grid max-w-5xl gap-6">
      <header className="grid gap-2">
        <Link href={base} className="link-accent w-fit">← Daily briefing</Link>
        <p className="eyebrow">{shell.project.name} · Director only {data && "· Day " + data.day}</p>
        <h1 className="display text-4xl sm:text-5xl">Character reasoning</h1>
        <p className="max-w-2xl text-soft">Give two people the same moment. See what each brings to it, then
          change one person’s past or aim while the other person’s view stays fixed.</p>
        <p className="max-w-2xl text-sm text-muted">This is a private experiment. Your scene, choices and readings
          stay out of Watch and the story. Leaving the page clears the draft.{" "}
          {fundedDay ? "Each model request needs a separate click. Previewing is free."
            : "Preview only · $0. No model requests are available."}</p>
        <nav className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <Link href={base + "/character-rules"} className="link-accent">Character rules</Link>
          <Link href={base + "/relationship-frames"} className="link-accent">Relationship perspectives</Link>
        </nav>
      </header>
      {data ? <ReasoningDesk key={projectId + "-" + data.day} cast={data.cast} project={projectId} fundedDay={fundedDay} />
        : <p role="alert">The current cast couldn’t load. Reload before comparing readings.</p>}
    </div>
  );
}
