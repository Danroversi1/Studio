"use client";
// The Posts desk: pick a character and a World story, get a checked 5-slide draft, edit,
// approve, copy the text. Text only (an image tool comes later).
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { decidePost, editPost, writePost } from "@/app/projects/[projectId]/post-actions";
import { STANDING_LABEL, type Standing } from "@/lib/knowledge/stories";
import { carouselText, SLIDE_LABEL, SLIDE_LIMIT, type Check, type Slide } from "@/lib/posts/carousel";
import { conversationText, TURN_LABEL, TURN_LIMIT, type Turn } from "@/lib/posts/conversation";
import type { PostRow } from "@/lib/posts/data";

type StoryLite = { key: string; headline: string; outlets: string[]; standing: Standing; latest: string; reports: number };
type CharLite = { id: string; name: string; role: string | null; hasVoice: boolean };
type R = { ok: true; note?: string; id?: string } | { ok: false; error: string };

const ago = (iso: string) => {
  const h = (Date.now() - Date.parse(iso)) / 3_600_000;
  return h < 1 ? "just now" : h < 24 ? `${Math.round(h)} h ago` : `${Math.round(h / 24)} d ago`;
};

function copy(text: string) { void navigator.clipboard?.writeText(text); }

export function PostsDesk({ projectId, canEdit, aiReady, stories, characters, posts }: {
  projectId: string; canEdit: boolean; aiReady: boolean; stories: StoryLite[]; characters: CharLite[]; posts: PostRow[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [who, setWho] = useState(characters.find((c) => c.hasVoice)?.id ?? characters[0]?.id ?? "");
  const [pick, setPick] = useState<string | null>(null);
  const [format, setFormat] = useState<"carousel" | "conversation">("carousel");
  const [deep, setDeep] = useState(false);
  const [partner, setPartner] = useState(characters.find((c) => c.id !== who)?.id ?? "");
  const [q, setQ] = useState("");
  const run = (f: () => Promise<R>) => start(async () => {
    setMsg(null);
    const r = await f().catch(() => ({ ok: false as const, error: "That didn't go through. Try again." }));
    setMsg(r.ok ? { kind: "ok", text: r.note ?? "Done." } : { kind: "error", text: r.error });
    if (r.ok) router.refresh();
  });
  const shown = useMemo(() => {
    const n = q.trim().toLowerCase();
    return stories.filter((s) => !n || `${s.headline} ${s.outlets.join(" ")}`.toLowerCase().includes(n)).slice(0, 30);
  }, [stories, q]);
  const nameOf = (id: string) => characters.find((c) => c.id === id)?.name ?? "A character";
  const chosen = characters.find((c) => c.id === who);

  return (
    <div className="flex flex-col gap-6">
      {canEdit && (
        <section className="panel flex flex-col gap-4 p-5" aria-labelledby="new-post-h">
          <h2 id="new-post-h" className="text-lg font-medium">Write a new post</h2>
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Format">
            {([["carousel", "Carousel (one character, 5 slides)"], ["conversation", "Conversation (two characters, 6 turns)"]] as const).map(([v, label]) => (
              <button key={v} type="button" aria-pressed={format === v} onClick={() => setFormat(v)}
                className={`border px-2 py-1 text-xs ${format === v ? "border-text bg-text text-panel-2" : "border-line hover:border-text"}`}>{label}</button>
            ))}
          </div>
          {!aiReady && <p className="text-sm text-warn">Writing posts needs the AI key on the server.</p>}
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex flex-wrap items-center gap-2 text-sm">{format === "conversation" ? "Who brings the news" : "Who writes it"}
              <select className="field min-h-9 w-auto" value={who} onChange={(e) => setWho(e.target.value)}>
                {characters.map((c) => <option key={c.id} value={c.id}>{c.name}{c.hasVoice ? "" : " (no writing voice yet)"}</option>)}
              </select>
            </label>
            {format === "conversation" && (
              <label className="flex flex-wrap items-center gap-2 text-sm">Who answers
                <select className="field min-h-9 w-auto" value={partner} onChange={(e) => setPartner(e.target.value)}>
                  <option value="">Choose…</option>
                  {characters.filter((c) => c.id !== who).map((c) => <option key={c.id} value={c.id}>{c.name}{c.hasVoice ? "" : " (no writing voice yet)"}</option>)}
                </select>
              </label>
            )}
          </div>
          {chosen && !chosen.hasVoice && (
            <p className="text-xs text-muted">Tip: fill in “How they write for an audience” and “Lines in their own words” on {chosen.name}&apos;s page, so the post sounds like them.</p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm">Which story</p>
            <input className="field min-h-9 w-64 text-sm" placeholder="Search the stories" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search the stories" />
          </div>
          {stories.length === 0 ? (
            <p className="text-sm text-muted">No World stories yet. Follow something in the World knowledge base first.</p>
          ) : (
            <ul className="flex max-h-96 flex-col divide-y divide-line overflow-y-auto border border-line" role="listbox" aria-label="Stories">
              {shown.map((s) => (
                <li key={s.key}>
                  <button type="button" role="option" aria-selected={pick === s.key} onClick={() => setPick(s.key)}
                    className={`flex w-full flex-col gap-0.5 px-3 py-2 text-left text-sm ${pick === s.key ? "bg-panel-2" : "hover:bg-panel-2"}`}>
                    <span className="font-medium">{s.headline}</span>
                    <span className="text-xs text-muted">{STANDING_LABEL[s.standing]} · {s.outlets.slice(0, 3).join(", ")}{s.outlets.length > 3 ? ` +${s.outlets.length - 3}` : ""} · {ago(s.latest)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="btn-primary" disabled={pending || !aiReady || !who || !pick || (format === "conversation" && (!partner || partner === who))}
              onClick={() => run(() => writePost({ projectId, characterId: who, storyKey: pick!, format, partnerId: format === "conversation" ? partner : null, deep: format === "conversation" && deep }))}>
              {pending ? "Writing…" : format === "conversation" ? `Write ${nameOf(who)} and ${partner && partner !== who ? nameOf(partner) : "…"} talking` : `Write it as ${nameOf(who)}`}
            </button>
            {format === "conversation" ? (
              <label className="flex items-center gap-2 text-xs text-muted">
                <input type="checkbox" checked={deep} onChange={(e) => setDeep(e.target.checked)} />
                Deeper arguments (Claude Sonnet, about 5¢ instead of under 1¢)
              </label>
            ) : <span className="text-xs text-muted">One AI call (Claude Haiku, well under 1¢ from the film&apos;s AI budget).</span>}
          </div>
        </section>
      )}
      {msg && <p role={msg.kind === "error" ? "alert" : "status"} className={`text-sm ${msg.kind === "error" ? "text-danger" : "text-muted"}`}>{msg.text}</p>}

      <section className="flex flex-col gap-4" aria-labelledby="posts-h">
        <h2 id="posts-h" className="text-lg font-medium">Posts</h2>
        {posts.length === 0 ? <p className="text-sm text-muted">None yet.</p>
          : posts.map((p) => <PostCard key={p.id} projectId={projectId} canEdit={canEdit} post={p}
              author={p.format === "conversation" && p.partner_id ? `${nameOf(p.character_id)} and ${nameOf(p.partner_id)}` : nameOf(p.character_id)} pending={pending} run={run} />)}
      </section>
    </div>
  );
}

function Checks({ checks }: { checks: Check[] }) {
  const bad = checks.filter((c) => !c.ok);
  return (
    <ul className="flex flex-col gap-1 text-xs">
      {(bad.length ? bad : checks.filter((c) => c.ok).slice(0, 3)).map((c) => (
        <li key={c.id} className={c.ok ? "text-ok" : c.block ? "text-danger" : "text-warn"}>
          {c.ok ? "✓" : c.block ? "✗" : "!"} {c.message}
        </li>
      ))}
      {!bad.length && <li className="text-muted">All {checks.length} checks pass.</li>}
    </ul>
  );
}

const DREW: [string, string][] = [["profile_fields", "profile fields"], ["reaction_rules", "reaction rules"], ["coverage_items", "items from their daily coverage"],
  ["mood_calls", "mood calls"], ["related_stories", "related World stories"], ["own_knowledge", "pieces of their own research"], ["impressions", "accepted impressions"], ["connections", "connections"]];

/** What the writer was given about the character, and what it says shaped the post. */
function DrewOn({ post, author }: { post: PostRow; author: string }) {
  const d = post.voice.drew_on;
  const why = post.voice.why ?? [];
  if (!d && !why.length) return null;
  const given = d ? DREW.filter(([k]) => Number(d[k]) > 0).map(([k, label]) => `${d[k]} ${label}`) : [];
  const missing = d ? DREW.filter(([k]) => !Number(d[k])).map(([, label]) => label) : [];
  return (
    <details className="text-xs">
      <summary className="cursor-pointer text-muted">Why {author} wrote this</summary>
      <div className="mt-2 flex flex-col gap-2">
        {why.length > 0 && <ul className="flex list-disc flex-col gap-1 pl-4">{why.map((w, i) => <li key={i}>{w}</li>)}</ul>}
        {d && <p className="text-muted">Given to the writer: their description and development notes{given.length ? `, ${given.join(", ")}` : ""}.
          {" "}{d.story_reached_them ? "This story was in their daily coverage." : "This story wasn't in their daily coverage."}</p>}
        {missing.length > 0 && <p className="text-muted">Nothing yet for: {missing.join(", ")}. Filling these in on {author}&apos;s page makes posts more specific.</p>}
      </div>
    </details>
  );
}

function PostCard({ projectId, canEdit, post, author, pending, run }: {
  projectId: string; canEdit: boolean; post: PostRow; author: string; pending: boolean; run: (f: () => Promise<R>) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [texts, setTexts] = useState(post.slides.map((s) => s.text));
  const blocked = post.checks.some((c) => !c.ok && c.block);
  const status = post.status === "approved" ? "Approved" : post.status === "rejected" ? "Set aside" : "Draft";
  return (
    <article className={`panel flex flex-col gap-3 p-5 ${post.status === "rejected" ? "opacity-60" : ""}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-medium">{post.format === "conversation" ? `${author} talk about` : `${author} on`}: {post.story.headline}</h3>
        <span className="text-xs text-muted">{status} · {post.story.standing_label}{post.voice.speakers ? ` · ${post.voice.speakers.map((x) => `${x.name}${x.stress ? ` ${x.stress.toLowerCase()}` : ""}`).join(", ")}` : post.voice.stress ? ` · written while ${post.voice.stress.toLowerCase()}` : ""} · {ago(post.created_at)}</span>
      </div>
      {post.format === "conversation" ? (
        <ol className="flex flex-col gap-2">
          {(post.slides as Turn[]).map((t, i) => (
            <li key={i} className={`flex max-w-3xl flex-col gap-1 border border-line p-3 ${i % 2 ? "self-end bg-panel" : "self-start bg-panel-2"}`}>
              <div className="flex items-center justify-between gap-3">
                <span className="eyebrow text-[10px]">{t.name}{TURN_LABEL[t.role] ? ` · ${TURN_LABEL[t.role]}` : ""}</span>
                {!editing && <button type="button" className="text-[11px] text-accent underline" onClick={() => copy(t.text)}>Copy</button>}
              </div>
              {editing ? (
                <>
                  <textarea className="field min-h-20 text-sm" value={texts[i]} maxLength={2000}
                    onChange={(e) => setTexts((x) => x.map((y, j) => (j === i ? e.target.value : y)))} aria-label={`Turn ${i + 1}, ${t.name}`} />
                  <span className={`text-[10px] ${texts[i].trim().length > TURN_LIMIT[t.role] ? "text-danger" : "text-muted"}`}>{texts[i].trim().length} / {TURN_LIMIT[t.role]}</span>
                </>
              ) : <p className="whitespace-pre-wrap text-sm">{t.text}</p>}
            </li>
          ))}
        </ol>
      ) : (
      <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {(post.slides as Slide[]).map((s, i) => (
          <li key={s.role} className="flex min-h-48 flex-col gap-2 border border-line bg-panel-2 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="eyebrow text-[10px]">{SLIDE_LABEL[s.role]}</span>
              {!editing && <button type="button" className="text-[11px] text-accent underline" onClick={() => copy(s.text)}>Copy</button>}
            </div>
            {editing ? (
              <>
                <textarea className="field min-h-40 flex-1 text-sm" value={texts[i]} maxLength={2000}
                  onChange={(e) => setTexts((t) => t.map((x, j) => (j === i ? e.target.value : x)))} aria-label={SLIDE_LABEL[s.role]} />
                <span className={`text-[10px] ${texts[i].trim().length > SLIDE_LIMIT[s.role] ? "text-danger" : "text-muted"}`}>{texts[i].trim().length} / {SLIDE_LIMIT[s.role]}</span>
              </>
            ) : <p className="whitespace-pre-wrap text-sm">{s.text}</p>}
          </li>
        ))}
      </ol>
      )}
      {post.format === "conversation" && (post.voice.source_note || post.voice.aims?.length) && (
        <div className="flex flex-col gap-1 border-l-2 border-line pl-3 text-xs">
          {post.voice.source_note && <p><span className="text-muted">Post note: </span>{post.voice.source_note}</p>}
          {post.voice.cta && <p><span className="text-muted">Ends with: </span>{post.voice.cta}</p>}
          {post.voice.aims?.filter((x) => x.aim).map((x) => <p key={x.name} className="text-muted">{x.name} wants: {x.aim}</p>)}
          {post.voice.temperature && <p className="text-muted">Temperature: {post.voice.temperature}</p>}
        </div>
      )}
      <Checks checks={post.checks} />
      <DrewOn post={post} author={author} />
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <button type="button" className="btn min-h-9" onClick={() => copy(post.format === "conversation" ? conversationText(post.slides as Turn[], post.voice) : carouselText(post.slides as Slide[]))}>Copy all</button>
        {canEdit && (editing ? (
          <>
            <button type="button" className="btn-primary min-h-9" disabled={pending}
              onClick={() => { run(() => editPost({ projectId, postId: post.id, texts, version: post.version })); setEditing(false); }}>Save and check</button>
            <button type="button" className="btn min-h-9" onClick={() => { setTexts(post.slides.map((s) => s.text)); setEditing(false); }}>Cancel</button>
          </>
        ) : (
          <>
            <button type="button" className="btn min-h-9" onClick={() => setEditing(true)}>Edit</button>
            {post.status !== "approved" && (
              <button type="button" className="btn-primary min-h-9" disabled={pending || blocked} title={blocked ? "Fix what the checks found first" : undefined}
                onClick={() => run(() => decidePost({ projectId, postId: post.id, status: "approved" }))}>Approve</button>
            )}
            {post.status !== "rejected" && (
              <button type="button" className="btn min-h-9" disabled={pending} onClick={() => run(() => decidePost({ projectId, postId: post.id, status: "rejected" }))}>Set aside</button>
            )}
            {post.status !== "draft" && (
              <button type="button" className="btn min-h-9" disabled={pending} onClick={() => run(() => decidePost({ projectId, postId: post.id, status: "draft" }))}>Back to draft</button>
            )}
          </>
        ))}
        {post.model && <span className="text-[11px] text-muted">{post.format === "conversation" ? "Written with" : "Slides 1–3 from the reports; 4–5 written with"} {/sonnet/i.test(post.model) ? "Claude Sonnet" : /haiku/i.test(post.model) ? "Claude Haiku" : post.model}.</span>}
      </div>
    </article>
  );
}
