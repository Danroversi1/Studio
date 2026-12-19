import { observatorySettings } from "@/lib/ticker/observatory-settings";
import { enabledExercise, rehearsal } from "@/lib/ticker/observatory";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Relationships } from "@/components/characters/relationships";
import { aiConfigured } from "@/lib/ai/configured";
import { getConnectContext } from "@/lib/knowledge/connect-data";
import { getProjectShell } from "@/lib/data";

export default async function RelationshipPage({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { projectId } = await params;
  const shell = await getProjectShell(projectId);
  if (!shell?.caps.can_edit) notFound();
  const { characters } = await getConnectContext(projectId);
  const q = await searchParams;
  const config = shell.caps.can_approve_canonical && q.exercise ? await observatorySettings(projectId) : null;
  const exercise = enabledExercise(config?.enabled, q.exercise);
  const first = characters.find((c) => c.id === q.first);
  const second = characters.find((c) => c.id === q.second && c.id !== first?.id);
  const initial = exercise
    ? {
        cue: rehearsal(exercise, q.variant === "reverse"),
        first: first?.id ?? "",
        second: first && second ? second.id : "",
      }
    : undefined;
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <Link className="text-sm text-muted" href={`/projects/${projectId}/connections`}>
        ← Connections
      </Link>
      <p className="eyebrow">{shell.project.name}</p>
      <h1 className="display text-4xl">Relationships</h1>
      {characters.length < 2 ? (
        <p>Add two characters to rehearse a scene.</p>
      ) : (
        <Relationships
          key={JSON.stringify(initial)}
          initial={initial}
          project={projectId}
          people={characters}
          approve={!!shell.caps.can_approve_canonical}
          ready={aiConfigured()}
        />
      )}
    </div>
  );
}
