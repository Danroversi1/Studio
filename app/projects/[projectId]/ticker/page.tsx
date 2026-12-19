// TICKER: a faceless feed of one real number a day. The film keeps a board of numbers
// (prediction-market odds, AI and tech signals) that Studio reads daily with no model. A post
// is one reading: the figure and its context are built by code, one line of meaning is
// written, the checks run, and a person approves. A post goes to Instagram only when a
// person presses "Approve and post" on it; nothing is scheduled.
import {observatorySettings} from "@/lib/ticker/observatory-settings";
import {ExerciseSettings} from "@/components/ticker/observatory-settings";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getProjectShell } from "@/lib/data";
import { getTickerDesk } from "@/lib/ticker/data";
import { aiConfigured } from "@/lib/ai/configured";
import { MarketLibrary } from "@/components/ticker/market-library";
import { TickerDesk } from "@/components/ticker/ticker-desk";

export const maxDuration = 120;

export default async function TickerPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const shell = await getProjectShell(projectId);
  if (!shell || !shell.caps.member || !shell.caps.can_review) notFound();
  const [desk, config] = await Promise.all([getTickerDesk(projectId), shell.caps.can_approve_canonical ? observatorySettings(projectId) : null]);
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <header className="flex flex-col gap-2">
        <p className="eyebrow">{shell.project.name}</p>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h1 className="display text-4xl leading-none sm:text-5xl">Ticker</h1>
          {!!config?.enabled.length && <Link href={`/projects/${projectId}/ticker/observatory`} className="btn-primary min-h-9 sm:ml-auto">Open Observatory</Link>}
          <Link href={`/projects/${projectId}/ticker/grid`} className="btn min-h-9">Open the grid workshop</Link>
        </div>
        <p className="max-w-3xl text-muted">
          One real number a day, with no character and no narrator. Studio reads each number from its public source, builds the
          slides that carry the facts, and has the explanation written from articles that bear on the number. Studio checks every draft; you edit
          and approve, then download the four slide images. Their colors come from the slide of your treatment you pick under
          &ldquo;The look&rdquo; (or the film's Look &amp; Feel). {desk.instagram ? <>A post goes to Instagram only when you press &ldquo;Approve and post&rdquo; on it; nothing is scheduled.</> : <>Nothing is posted or scheduled for you.</>}
        </p>
      </header>
      {config && <ExerciseSettings key={projectId} project={projectId} enabled={config.enabled} version={config.version} />}
      {shell.caps.can_approve_canonical && <MarketLibrary key={projectId} project={projectId} />}
      <TickerDesk projectId={projectId} canEdit={!!shell.caps.can_edit} aiReady={aiConfigured()} theme={desk.theme} look={desk.look} deck={desk.deck} kbVoice={desk.kbVoice} kbCount={desk.kbCount} concept={desk.concept} board={desk.board} topId={desk.topId}
        posts={desk.posts} audiences={desk.audiences} instagram={desk.instagram} published={desk.published} topics={desk.topics} />
    </div>
  );
}
