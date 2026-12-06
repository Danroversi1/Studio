// POSTS: characters write about today's real news as Instagram carousels (text only for now).
// Slides 1–3 are the facts, built from the reports; slide 4 is the character's view; slide 5
// invites people to follow. Drafts are checked by code and approved by her. Nothing is posted.
import { notFound } from "next/navigation";
import { getProjectShell } from "@/lib/data";
import { getPostsDesk } from "@/lib/posts/data";
import { aiConfigured } from "@/lib/ai/configured";
import { PostsDesk } from "@/components/posts/posts-desk";

export const maxDuration = 90;

export default async function PostsPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const shell = await getProjectShell(projectId);
  if (!shell || !shell.caps.member || !shell.caps.can_review) notFound();
  const desk = await getPostsDesk(projectId);
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <header className="flex flex-col gap-2">
        <p className="eyebrow">{shell.project.name}</p>
        <h1 className="display text-4xl leading-none sm:text-5xl">Posts</h1>
        <p className="max-w-3xl text-muted">
          A character writes about a real news story as a 5-slide carousel. Slides 1–3 are the facts, taken from the reports
          (the headline, who reported it, what they said). Slide 4 is the character&apos;s view, slide 5 invites people to follow.
          Studio checks every draft; you edit and approve. Text only for now, and nothing is posted for you.
        </p>
      </header>
      <PostsDesk projectId={projectId} canEdit={!!shell.caps.can_edit} aiReady={aiConfigured()}
        stories={desk.stories.map((s) => ({ key: s.key, headline: s.headline, outlets: s.outlets, standing: s.standing, latest: s.latest, reports: s.reports.length }))}
        characters={desk.characters} posts={desk.posts} />
    </div>
  );
}
