import { sceneChoice } from "@/lib/characters/living-cast";
import Link from "next/link";
import { ROLE_LABEL } from "@/lib/characters/roles";
import type { Pressure } from "@/lib/characters/living-cast";
import type { loadBriefing } from "./data";

type Data = Awaited<ReturnType<typeof loadBriefing>>;
function trend(c: Pressure) {
  if (c.delta === null)
    return c.history.length === 1 ? "New" : c.history.some((e) => e.action === "reopen") ? "Reopened" : "New";
  return c.delta === 0 ? "Steady" : (c.delta > 0 ? "+" : "") + c.delta + " since yesterday";
}

export function Cast({ data, base }: { data: Data; base: string }) {
  return (
    <section className="grid gap-4 scroll-mt-6" id="cast">
      <h2 className="display text-3xl">The living cast</h2>
      <p className="text-sm text-muted">
        Stress and happiness range from −100 to +100. Each open concern has its own intensity out of 100.
        Changes compare today with the previous story day.
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        {data.cast.map((p) => (
          <article key={p.id} className="panel grid content-start gap-3 min-w-0 p-4 text-sm">
            <div className="flex items-baseline justify-between gap-2 flex-wrap">
              <h3 className="text-xl font-semibold">
                <Link
                  className="hover:underline"
                  prefetch={false}
                  href={base + "/items/" + p.id + "#concerns"}
                >
                  {p.name} ↗
                </Link>
              </h3>
              <span className="eyebrow">{p.role ? ROLE_LABEL[p.role] : "Role unset"}</span>
            </div>
            <p className="tabular-nums">
              {p.mood ? (
                <>
                  Stress <strong>{p.mood.stress}</strong> · Happiness <strong>{p.mood.happiness}</strong>
                  {p.mood.baseline && <span className="text-muted"> · Default baseline</span>}
                </>
              ) : (
                "Mood not tracked"
              )}
            </p>
            {p.mood && (
              <Link className="text-accent" prefetch={false} href={base + "/world/briefing/dynamics?character=" + p.id}>
                Review emotional response →
              </Link>
            )}
            {!p.open.length && <p className="text-muted">No open concerns</p>}
            {p.open.map((c) => (
              <div className="grid gap-1 border-t border-line pt-2" key={c.root.id}>
                <div className="flex flex-wrap justify-between gap-2 text-xs">
                  <span>
                    {c.kind} · <strong>{c.intensity}/100</strong>
                  </span>
                  <span className="text-muted">
                    {trend(c)}
                    {!c.intensity && " · Dormant"}
                  </span>
                </div>
                <progress
                  className="h-1 w-full accent-current"
                  aria-label={c.title}
                  max={100}
                  value={c.intensity}
                />
                <p>{c.title}</p>
              </div>
            ))}
            <div className="grid gap-1 text-xs text-muted">
              {p.through ? <p>Routine coverage through {p.through}</p> : <p>Timeline unavailable</p>}
              {p.feed.length ? (
                <details>
                  <summary className="cursor-pointer text-accent">
                    Available reports ({p.feed.length})
                  </summary>
                  <ul>
                    {p.feed.map((item, i) => (
                      <li key={i} className="mt-2">
                        {item.date} · {item.source} — {item.title}
                      </li>
                    ))}
                  </ul>
                </details>
              ) : (
                p.through && <p>No reports in reach this week</p>
              )}
              {!!p.open.length && (
                <p>
                  {p.signals ? (
                    <a href="#external" className="text-accent">
                      Evidence to review ({p.signals})
                    </a>
                  ) : (
                    "No new matching evidence"
                  )}
                  {!!p.missing && (
                    <a className="text-accent" href="#gaps">
                      {" "}
                      · Missing prices ({p.missing})
                    </a>
                  )}
                </p>
              )}
              {p.open.some((c) => c.intensity > 0) && (
                <a href={"#inner-" + p.id} className="text-accent">
                  Explore internal pressure ↓
                </a>
              )}
            </div>
          </article>
        ))}
      </div>
      {!data.cast.length && <p>No active characters in this film.</p>}
    </section>
  );
}

export function Internal({ data }: { data: Data }) {
  const active = data.cast.filter((p) => p.open.some((c) => c.intensity > 0));
  return (
    <section id="internal" className="grid gap-4 scroll-mt-6">
      <h2 className="display text-3xl">Internal pressure</h2>
      <p className="text-sm text-muted">
        Private rehearsal prompts drawn from open concerns, even when the world is quiet. The two strongest
        concerns set up a choice when both are active.
      </p>
      {!active.length && <p>No concerns above zero today.</p>}
      {active.map((p) => {
        const [first, second] = p.open.filter((c) => c.intensity > 0);
        return (
          <article id={"inner-" + p.id} key={p.id} className="panel grid gap-3 p-5 scroll-mt-6">
            <h3 className="text-xl font-semibold">{p.name}</h3>
            {[first, second].filter(Boolean).map((c) => (
              <div key={c.root.id} className="grid gap-1">
                <p className="text-xs text-muted">
                  {c.kind} · {c.intensity}/100 · Opened day {c.root.day} · Latest entry day {c.last.day}
                </p>
                <p className="font-medium">{c.title}</p>
                <p className="text-sm">{c.root.note}</p>
                <p className="text-sm text-muted">What would settle it — {c.test}</p>
              </div>
            ))}
            <p className="border-l-2 border-accent pl-3">
              {second
                ? `If ${p.name} could take just one step today, which would come first? What would someone else see them put off?`
                : first.kind === "Fear"
                  ? `If the answer had to wait another day, what precaution might ${p.name} take now? Who might pay for it?`
                  : `What could ${p.name} do today that would make it harder to walk away tomorrow?`}
            </p>
          </article>
        );
      })}
    </section>
  );
}

export function Pairs({ data }: { data: Data }) {
  return (
    <section id="pairs" className="grid gap-4 scroll-mt-6">
      <h2 className="display text-3xl">Interpersonal pressure</h2>
      <p className="text-sm text-muted">
        Possible scenes based on names in concerns or approved relationships. A mention can be ambiguous. Keep
        private motives out of shared dialogue unless the character knows them.
      </p>
      {!data.pairs.length && <p>No active concerns connected by name or relationship today.</p>}
      {data.pairs.map((pair) => {
        const { a, b, first, second, ab, ba, namedBy } = pair;
        return (
          <article key={a.id + b.id} className="panel grid gap-3 p-5">
            <h3 className="text-xl font-semibold">
              {a.name} &amp; {b.name}
            </h3>
            {!!namedBy.length && (
              <p className="text-xs text-muted">
                {namedBy.length === 2
                  ? "Each concern names the other character"
                  : namedBy[0] + "’s concern names the other character"}
              </p>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              {[
                { p: a, c: first, arc: ab, other: b },
                { p: b, c: second, arc: ba, other: a },
              ].map(({ p, c, arc, other }) => (
                <div className="grid gap-2 content-start border-t border-line pt-3" key={p.id}>
                  <a className="text-accent text-sm" href={"#inner-" + p.id}>
                    {p.name} · {c.kind} {c.intensity}/100
                  </a>
                  <p>{c.title}</p>
                  <p className="text-sm text-muted">{c.root.note}</p>
                  {arc && (
                    <p className="text-sm">
                      {p.name} → {other.name} · Day {arc.day} · {arc.reason}
                    </p>
                  )}
                </div>
              ))}
            </div>
            <p className="border-l-2 border-accent pl-3">{sceneChoice(pair)}</p>
          </article>
        );
      })}
    </section>
  );
}
