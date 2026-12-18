"use client";
import { Appraisal } from "./appraisal";
import { useState, useTransition } from "react";
import {
  marketHistory,
  openMarkets,
  followMarket,
  linkMarket,
  unlinkMarket,
} from "@/app/projects/[projectId]/market-actions";
import { candidate, currentLink, relations, type Relation, type LinkRow } from "@/lib/ticker/market-stakes";

type Desk = Awaited<ReturnType<typeof openMarkets>>;
export function MarketLibrary({ project }: { project: string }) {
  const [desk, setDesk] = useState<Desk>(),
    [busy, start] = useTransition();
  const [note, setNote] = useState(""),
    [search, setSearch] = useState(""),
    [stakeId, setStake] = useState("");
  const [revision, setRevision] = useState(0);
  const [history, setHistory] = useState<{ series: string; rows: LinkRow[] }>();
  function showHistory(series: string) {
    if (history?.series === series) {
      setHistory(undefined);
      return;
    }
    start(async () => {
      setNote("");
      try {
        setHistory({ series, rows: await marketHistory(project, series) });
      } catch {
        setNote("Couldn’t load earlier approvals. Check your director access and try again.");
      }
    });
  }
  function refresh(action?: () => Promise<string>) {
    start(async () => {
      setNote("");
      let message: string | undefined;
      try {
        setHistory(undefined);
        message = await action?.();
        setDesk(await openMarkets(project));
        setRevision((n) => n + 1);
        setNote(message ?? "");
      } catch {
        setNote(
          [message, "Couldn’t refresh the library. Reopen it to check the film and permissions."]
            .filter(Boolean)
            .join(" "),
        );
        setDesk(undefined);
      }
    });
  }
  const stake = desk?.stakes.find((s) => s.id === stakeId);
  const markets = (desk?.markets ?? [])
    .filter((m) =>
      [m.question, m.film, m.ref, m.adapter].join(" ").toLowerCase().includes(search.trim().toLowerCase()),
    )
    .map((m) => ({ m, match: candidate(stake?.body ?? "", m.question) }))
    .sort(
      (a, b) =>
        b.match.score - a.match.score ||
        Number(!!a.match.warning) - Number(!!b.match.warning) ||
        Number(b.m.local) - Number(a.m.local),
    );
  return (
    <section className="panel p-5 space-y-3">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="eyebrow">Director · Societal signals</p>
          <h2 className="text-lg font-medium">Market library</h2>
        </div>
        <button
          type="button"
          className="btn"
          disabled={busy}
          onClick={() => {
            if (desk) {
              setDesk(undefined);
              setNote("");
            } else refresh();
          }}
        >
          {desk ? "Close library" : "Open market library"}
        </button>
      </header>
      <p className="text-sm text-muted">
        Follow markets from films you direct. Each film controls its own daily readings. Links guide rehearsal
        without changing emotions or publishing a post.
      </p>
      <p role="status" className="text-sm">
        {busy ? "Updating library…" : note}
      </p>
      {desk && (
        <fieldset disabled={busy} className="min-w-0 space-y-3 text-sm">
          <label className="block">
            Character stake · Day {desk.day}
            <select
              className="field w-full"
              value={stake?.id ?? ""}
              onChange={(e) => setStake(e.target.value)}
            >
              <option value="">Browse all markets</option>
              {desk.stakes.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · {s.body} ({s.weight}) · Day {s.day}
                </option>
              ))}
            </select>
          </label>
          <Appraisal
            key={revision + ":" + (stake?.id ?? "all")}
            project={project}
            day={desk.day}
            stake={stake}
          />
          {!desk.stakes.length && (
            <p>To link a future, open a character’s rehearsal room and approve a stake under a commitment.</p>
          )}
          {stake && (
            <div className="bg-panel-2 p-3 rounded-md break-words">
              <strong>
                {stake.name} · {stake.weight < 0 ? "Dreads" : stake.weight > 0 ? "Wants" : "Neutral"} (
                {stake.weight})
              </strong>
              <p>{stake.body}</p>
              <p className="text-xs text-muted">
                Shared words help sort the list. Check the actor, outcome, deadline and resolution rules.
                Wanting to prevent an event does not change what Yes means.
              </p>
            </div>
          )}
          <input
            type="search"
            aria-label="Search market library"
            className="field w-full"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by question, provider or film"
          />
          {!markets.length && (
            <p>No matching markets. Try another search or add a market on the Ticker board.</p>
          )}
          <div className="max-h-[32rem] overflow-auto divide-y divide-line">
            {markets.map(({ m, match }) => {
              const existing = desk.links.filter((l) => l.series_id === m.id);
              const previous = existing.find((l) => l.stake_id === stake?.id);
              return (
                <article key={m.id} className="py-4 space-y-2 break-words">
                  <p className="text-xs text-muted">
                    {m.local ? "This film" : m.film} · {m.adapter} · {m.ref} {m.paused && "· Paused"}{" "}
                    {m.deadline && "· Ends " + m.deadline}
                  </p>
                  <a href={m.url} target="_blank" rel="noopener noreferrer" className="underline font-medium">
                    {m.question} ↗
                  </a>
                  {stake && match.shared.length > 0 && (
                    <p className="text-xs">
                      Shared words · {match.shared.join(", ")} {match.warning && " · " + match.warning}
                    </p>
                  )}
                  {existing.map((l) => {
                    const s = desk.stakes.find((x) => x.id === l.stake_id);
                    return (
                      <div key={l.id} className="flex flex-wrap gap-2 items-center">
                        <span>
                          {s ? s.name + " · " + s.body : "Stake unavailable"} · {relations[l.relation]} · Day{" "}
                          {l.day}
                          {(!s || !currentLink(l, m, s, desk.day)) && " · Inactive, review before relinking"}
                        </span>
                        <button
                          type="button"
                          className="btn text-xs"
                          onClick={() =>
                            refresh(async () => {
                              const error = await unlinkMarket(project, l.id, desk.day);
                              return error ?? "Link ended. Earlier approvals are in history.";
                            })
                          }
                        >
                          Unlink
                        </button>
                      </div>
                    );
                  })}
                  {m.local && (
                    <div>
                      <button
                        type="button"
                        className="btn text-xs"
                        aria-expanded={history?.series === m.id}
                        onClick={() => showHistory(m.id)}
                      >
                        {history?.series === m.id ? "Hide history" : "Approval history"}
                      </button>
                      {history?.series === m.id && (
                        <div className="text-xs space-y-2 mt-2">
                          <p>
                            {history.rows.length
                              ? "Earlier approvals · latest 50, newest first"
                              : "No earlier approvals."}
                          </p>
                          {history.rows.map((row) => {
                            const prior = desk.stakes.find((s) => s.id === row.stake_id);
                            return (
                              <p key={row.id}>
                                Approved day {row.day} · Ended day {row.ended_day} ·{" "}
                                {prior ? prior.name + " · " + prior.body : "Stake unavailable"} ·{" "}
                                {relations[row.relation]}
                                <br />
                                {row.question} {row.deadline && " · " + row.deadline}
                              </p>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                  {!m.local ? (
                    <div>
                      <button
                        type="button"
                        className="btn"
                        onClick={() =>
                          refresh(async () => {
                            const r = await followMarket(project, m.id);
                            return r.ok ? (r.note ?? "Following.") : r.error;
                          })
                        }
                      >
                        Follow in this film
                      </button>
                    </div>
                  ) : (
                    stake &&
                    !m.paused && (
                      <form
                        key={JSON.stringify([m.question, m.deadline, stake.id, previous?.id, desk.day])}
                        className="flex flex-wrap gap-2"
                        onSubmit={(e) => {
                          e.preventDefault();
                          const relation = new FormData(e.currentTarget).get("relation") as Relation;
                          refresh(async () => {
                            const error = await linkMarket(
                              project,
                              { id: m.id, question: m.question, deadline: m.deadline },
                              stake.id,
                              relation,
                              desk.day,
                              previous?.id ?? null,
                            );
                            if (error) return error;
                            return "Link approved for " + stake.name + ".";
                          });
                        }}
                      >
                        <select
                          name="relation"
                          required
                          className="field max-w-full"
                          aria-label={"Contract meaning for " + m.ref}
                          defaultValue=""
                        >
                          <option value="">Compare with the stake…</option>
                          {Object.entries(relations).map(([k, v]) => (
                            <option key={k} value={k}>
                              {v}
                            </option>
                          ))}
                        </select>
                        <button className="btn-primary">
                          {previous ? "Approve replacement" : "Approve link"}
                        </button>
                      </form>
                    )
                  )}
                </article>
              );
            })}
          </div>
        </fieldset>
      )}
    </section>
  );
}
