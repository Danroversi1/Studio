import { Cast, Internal, Pairs } from "./cast";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getProjectShell } from "@/lib/data";
import { loadBriefing } from "./data";

export default async function DailyBriefing({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const shell = await getProjectShell(projectId);
  if (!shell?.caps.member || !shell.caps.can_review || !shell.caps.can_approve_canonical) notFound();
  const base = `/projects/${projectId}`;
  const review = (id: string) => `${base}/items/${id}#concerns`;
  const data = await loadBriefing(projectId).catch(() => null);
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 break-words">
      <header className="grid gap-3">
        <Link className="text-sm text-accent" href={base + "/world"}>
          ← World &amp; Time
        </Link>
        <p className="eyebrow">
          {shell.project.name} · Director only {data && "· Day " + data.day}
        </p>
        <h1 className="display text-4xl sm:text-5xl">Daily briefing</h1>
        <p className="max-w-2xl text-muted">
          Rehearsal ideas for the open story day. A report in someone’s feed doesn’t mean they read it. A
          price move can suggest a reaction without explaining what happened.
        </p>
      </header>
      {!data ? (
        <p role="alert">The briefing couldn’t load completely. Reload before reviewing today’s evidence.</p>
      ) : (
        <>
          <nav aria-label="Briefing sections" className="flex flex-wrap gap-3 text-sm text-accent">
            <a href="#cast">Living cast</a>
            <Link prefetch={false} href={base + "/world/briefing/character-rules"}>Character rules →</Link>
            <Link prefetch={false} href={base + "/world/briefing/relationship-frames"}>Relationship perspectives →</Link>
            <Link prefetch={false} href={base + "/world/briefing/character-reasoning"}>Character reasoning →</Link>
            <Link prefetch={false} href={base + "/world/briefing/rehearsal"}>30-day rehearsal →</Link>
            <Link prefetch={false} href={base + "/world/briefing/dynamics/cast"}>Daily cast review →</Link>
            <Link prefetch={false} href={base + "/world/briefing/dynamics"}>Emotional dynamics →</Link>
            <a href="#external">External pressure</a>
            <a href="#internal">Internal pressure</a>
            <a href="#pairs">Interpersonal pressure</a>
          </nav>
          <dl className="grid grid-cols-3 gap-3 border-y border-line py-4">
            {[
              [data.cast.length, "Active characters"],
              [data.count, "Open concerns"],
              [data.groups.filter((g) => g.contrast).length, "Opposite reactions"],
            ].map(([value, label]) => (
              <div key={label} className="flex flex-col-reverse gap-1">
                <dt className="text-xs text-muted">{label}</dt>
                <dd className="display text-3xl">{value}</dd>
              </div>
            ))}
          </dl>
          <Cast data={data} base={base} />
          <section className="grid gap-4 scroll-mt-6" id="external">
            <h2 className="display text-3xl">External pressure</h2>
            <p className="text-sm text-muted">
              Opposite reactions mean one concern could intensify while another eases. The characters may
              still agree. Review each suggestion in Open concerns. Nothing changes here.
            </p>
            {!data.groups.length && (
              <p className="panel p-5">
                {!data.count
                  ? "Open a concern on a character page to start."
                  : !data.anchor
                    ? "Set a timeline anchor or collect the first coverage snapshot."
                    : "No unused evidence matched the open concerns within each character’s reach."}
              </p>
            )}
            {data.groups.map(({ id, signal, reactions, contrast, shared, scene }) => (
              <article key={id} className="panel grid min-w-0 gap-4 p-5 sm:p-6">
                <div className="flex flex-wrap justify-between gap-2 text-xs">
                  <span className="eyebrow text-accent">
                    {contrast ? "Opposite reactions" : shared ? "Shared source" : "Individual pressure"}
                  </span>
                  <time dateTime={signal.date}>{signal.date}</time>
                </div>
                <h2 className="text-xl font-semibold">{signal.title}</h2>
                {signal.url && (
                  <a
                    className="w-fit text-sm text-accent underline"
                    href={signal.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Open source ↗
                  </a>
                )}
                <div className="grid gap-4 sm:grid-cols-2">
                  {reactions.map((r) => (
                    <section
                      key={r.root}
                      className="grid min-w-0 content-start gap-2 border-t border-line pt-3 text-sm"
                    >
                      <h3 className="text-lg font-semibold">{r.name}</h3>
                      <p className="text-xs text-muted">
                        {r.signal.source} · Through {r.through}
                      </p>
                      <p>{r.title}</p>
                      <p className="font-medium">
                        {r.kind} · {r.intensity}/100 ·{" "}
                        {r.signal.suggested === "reinforce"
                          ? "↑ Could intensify"
                          : r.signal.suggested === "counter"
                            ? "↓ Could ease"
                            : "Direction open"}
                      </p>
                      <p className="text-muted">{r.signal.reason}</p>
                      <Link prefetch={false} href={review(r.character)} className="text-accent">
                        Review {r.name}’s concerns →
                      </Link>
                    </section>
                  ))}
                </div>
                <div className="grid gap-2 border-l-2 border-accent pl-4">
                  <h3 className="eyebrow">Possible scene · Private director notes</h3>
                  <p className="whitespace-pre-line">{scene}</p>
                </div>
              </article>
            ))}
            {!!data.gaps.length && (
              <details id="gaps" className="panel p-5">
                <summary className="cursor-pointer">
                  Missing daily prices · {data.gaps.length} influence links
                </summary>
                <p className="my-3 text-sm text-muted">
                  Two consecutive readings are required. Check market history from the character’s concern.
                </p>
                {data.gaps.map((g, i) => (
                  <p key={i} className="py-1 text-sm">
                    <Link className="text-accent" href={review(g.character)}>
                      {g.name}
                    </Link>{" "}
                    · Through {g.through} · {g.question}
                  </p>
                ))}
              </details>
            )}
          </section>
          <Internal data={data} />
          <Pairs data={data} />
        </>
      )}
    </div>
  );
}
