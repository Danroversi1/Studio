"use client";
// The Posts desk: pick a character and a World story, get a checked 5-slide draft, edit,
// approve, copy the text. Text only (an image tool comes later).
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { archiveAudience, decidePost, editPost, saveAudience, writePost } from "@/app/projects/[projectId]/post-actions";
import { AUDIENCE_PROFILE_MAX, defaultAudienceId, type Audience } from "@/lib/posts/audience";
import { STANDING_LABEL, type Standing } from "@/lib/knowledge/stories";
import { carouselText, SLIDE_LABEL, SLIDE_LIMIT, type Check, type Slide } from "@/lib/posts/carousel";
import { conversationText, TURN_LABEL, TURN_LIMIT, type Turn } from "@/lib/posts/conversation";
import { CRITIQUE_KEYS, DUET_LABEL, DUET_LIMIT, duetText, type DuetSlide } from "@/lib/posts/duet";
import type { PostRow } from "@/lib/posts/data";

type StoryLite = { key: string; headline: string; outlets: string[]; standing: Standing; latest: string; reports: number };
type CharLite = { id: string; name: string; role: string | null; hasVoice: boolean };
type R = { ok: true; note?: string; id?: string } | { ok: false; error: string };

const ago = (iso: string) => {
  const h = (Date.now() - Date.parse(iso)) / 3_600_000;
  return h < 1 ? "just now" : h < 24 ? `${Math.round(h)} h ago` : `${Math.round(h / 24)} d ago`;
};

function copy(text: string) { void navigator.clipboard?.writeText(text); }

type Fmt = "dialogue" | "carousel" | "conversation";
const FORMATS: [Fmt, string][] = [["dialogue", "News carousel (2–4 characters; OpenAI drafts, Claude edits)"], ["carousel", "Carousel (one character, 5 slides)"], ["conversation", "Conversation (two characters, 6 turns)"]];
const listNames = (n: string[]) => (n.length <= 2 ? n.join(" and ") : `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}`);
const charLabel = (c: CharLite) => `${c.name}${c.role ? ` (${c.role})` : ""}${c.hasVoice ? "" : " · no writing voice yet"}`;

export function PostsDesk({ projectId, canEdit, aiReady, openai, stories, characters, posts, audiences }: {
  projectId: string; canEdit: boolean; aiReady: boolean; openai: { ready: boolean; model: string; maxOutputTokens: number };
  stories: StoryLite[]; characters: CharLite[]; posts: PostRow[]; audiences: Audience[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [who, setWho] = useState(characters.find((c) => c.hasVoice)?.id ?? characters[0]?.id ?? "");
  const [pick, setPick] = useState<string | null>(null);
  const [format, setFormat] = useState<Fmt>("dialogue");
  const [from, setFrom] = useState<"world" | "manual">("world");
  const [manual, setManual] = useState({ headline: "", status: "", notes: "" });
  const [srcs, setSrcs] = useState([{ outlet: "", url: "", date: "" }, { outlet: "", url: "", date: "" }, { outlet: "", url: "", date: "" }]);
  const [notes, setNotes] = useState("");
  const [direction, setDirection] = useState("");
  const [extras, setExtras] = useState<string[]>([]);
  const [audienceId, setAudienceId] = useState(defaultAudienceId(audiences));
  const pair = format !== "carousel";
  const storyReady = from === "world" ? !!pick : manual.headline.trim().length >= 8 && srcs.some((x) => x.outlet.trim());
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
            {FORMATS.map(([v, label]) => (
              <button key={v} type="button" aria-pressed={format === v} onClick={() => setFormat(v)}
                className={`border px-2 py-1 text-xs ${format === v ? "border-text bg-text text-panel-2" : "border-line hover:border-text"}`}>{label}</button>
            ))}
          </div>
          {!aiReady && <p className="text-sm text-warn">Writing posts needs the AI key on the server.</p>}
          {format === "dialogue" && (openai.ready
            ? <p className="text-xs text-muted">OpenAI ({openai.model}, up to {openai.maxOutputTokens} tokens per draft) writes the first draft. Claude Sonnet reviews it and may ask for one revision. About 5–10¢ a post; the OpenAI part is billed to your OpenAI account.</p>
            : <div className="border border-warn/50 bg-warn/10 px-3 py-2 text-sm">
                <p className="font-medium">OpenAI isn&apos;t connected yet.</p>
                <p className="text-xs">Create an API key at platform.openai.com, then add it in Vercel (project studio → Environment Variables) as <code>OPENAI_API_KEY</code>, type Secret, Production, and redeploy. Optional: <code>OPENAI_POST_MODEL</code> (default {openai.model}) and <code>OPENAI_POST_MAX_OUTPUT_TOKENS</code> (default {openai.maxOutputTokens}). The key stays on the server; it is never typed into Studio or sent to the browser.</p>
              </div>)}
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex flex-wrap items-center gap-2 text-sm">{format === "conversation" ? "Who brings the news" : format === "dialogue" ? "Characters: first" : "Who writes it"}
              <select className="field min-h-9 w-auto" value={who} onChange={(e) => setWho(e.target.value)}>
                {characters.map((c) => <option key={c.id} value={c.id}>{charLabel(c)}</option>)}
              </select>
            </label>
            {pair && (
              <label className="flex flex-wrap items-center gap-2 text-sm">{format === "dialogue" ? "Second" : "Who answers"}
                <select className="field min-h-9 w-auto" value={partner} onChange={(e) => setPartner(e.target.value)}>
                  <option value="">Choose…</option>
                  {characters.filter((c) => c.id !== who).map((c) => <option key={c.id} value={c.id}>{charLabel(c)}</option>)}
                </select>
              </label>
            )}
            {format === "dialogue" && extras.map((x, i) => (
              <label key={i} className="flex flex-wrap items-center gap-2 text-sm">{i ? "Fourth" : "Third"}
                <select className="field min-h-9 w-auto" value={x} onChange={(e) => setExtras((r) => r.map((y, j) => (j === i ? e.target.value : y)))}>
                  <option value="">Choose…</option>
                  {characters.filter((c) => c.id !== who && c.id !== partner && !extras.some((y, j) => j !== i && y === c.id)).map((c) => <option key={c.id} value={c.id}>{charLabel(c)}</option>)}
                </select>
                <button type="button" className="text-xs text-muted underline" onClick={() => setExtras((r) => r.filter((_, j) => j !== i))}>Remove</button>
              </label>
            ))}
            {format === "dialogue" && extras.length < 2 && (
              <button type="button" className="text-xs text-accent underline" onClick={() => setExtras((r) => [...r, ""])}>+ Add a character (optional)</button>
            )}
          </div>
          {chosen && !chosen.hasVoice && (
            <p className="text-xs text-muted">Tip: fill in “How they write for an audience” and “Lines in their own words” on {chosen.name}&apos;s page, so the post sounds like them.</p>
          )}
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Where the story comes from">
            <span className="mr-1 text-sm">Which story</span>
            {([["world", "From the World"], ["manual", "Enter a story"]] as const).map(([v, label]) => (
              <button key={v} type="button" aria-pressed={from === v} onClick={() => setFrom(v)}
                className={`border px-2 py-1 text-xs ${from === v ? "border-text bg-text text-panel-2" : "border-line hover:border-text"}`}>{label}</button>
            ))}
          </div>
          {from === "manual" ? (
            <div className="flex flex-col gap-2">
              <input className="field text-sm" placeholder="Headline, as reported" maxLength={300} value={manual.headline} onChange={(e) => setManual((m) => ({ ...m, headline: e.target.value }))} aria-label="Headline" />
              {srcs.map((x, i) => (
                <div key={i} className="grid gap-2 sm:grid-cols-[1fr_2fr_auto]">
                  <input className="field min-h-9 text-sm" placeholder={i ? "Another outlet (optional)" : "Outlet (who reported it)"} maxLength={80} value={x.outlet} onChange={(e) => setSrcs((r) => r.map((y, j) => (j === i ? { ...y, outlet: e.target.value } : y)))} aria-label={`Outlet ${i + 1}`} />
                  <input className="field min-h-9 text-sm" placeholder="Link to the report" type="url" value={x.url} onChange={(e) => setSrcs((r) => r.map((y, j) => (j === i ? { ...y, url: e.target.value } : y)))} aria-label={`Link ${i + 1}`} />
                  <input className="field min-h-9 text-sm" type="date" value={x.date} onChange={(e) => setSrcs((r) => r.map((y, j) => (j === i ? { ...y, date: e.target.value } : y)))} aria-label={`Date published ${i + 1}`} />
                </div>
              ))}
              <label className="flex flex-wrap items-center gap-2 text-sm">How well supported
                <select className="field min-h-9 w-auto text-sm" value={manual.status} onChange={(e) => setManual((m) => ({ ...m, status: e.target.value }))}>
                  <option value="">Work it out from the outlets</option>
                  <option value="reported">Reported by several outlets</option><option value="single">One outlet so far</option>
                  <option value="rumor">Unconfirmed: a rumor or allegation</option><option value="disputed">Disputed</option>
                </select>
              </label>
              <p className="text-xs text-muted">Studio doesn&apos;t check the news itself. The post will state exactly what you enter here, so check the reports first.</p>
            </div>
          ) : (<>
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
          </>)}
          {format === "dialogue" && (<>
            <textarea className="field min-h-16 text-sm" maxLength={1500} placeholder="Source notes (optional): what the reports establish, in your words. The writers may use these facts and nothing beyond them."
              value={from === "manual" ? manual.notes : notes} onChange={(e) => (from === "manual" ? setManual((m) => ({ ...m, notes: e.target.value })) : setNotes(e.target.value))} aria-label="Source notes" />
            <label className="flex flex-wrap items-center gap-2 text-sm">Audience
              <select className="field min-h-9 w-auto text-sm" value={audienceId} onChange={(e) => setAudienceId(e.target.value)}>
                {audiences.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                <option value="">No specific audience</option>
              </select>
              <span className="text-xs text-muted">Claude edits the draft for them and writes the brief for the final version.</span>
            </label>
            <textarea className="field min-h-16 text-sm" maxLength={1200} placeholder="Direction for this post (optional): what each character is after, what to avoid."
              value={direction} onChange={(e) => setDirection(e.target.value)} aria-label="Direction for this post" />
          </>)}
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="btn-primary" disabled={pending || !aiReady || !who || !storyReady || (pair && (!partner || partner === who)) || (format === "dialogue" && extras.some((x) => !x)) || (format === "dialogue" && !openai.ready)}
              onClick={() => run(() => writePost({ projectId, characterId: who, storyKey: from === "world" ? pick : null,
                manual: from === "manual" ? { headline: manual.headline, sources: srcs.filter((x) => x.outlet.trim()), status: manual.status, notes: manual.notes } : null,
                notes: from === "world" ? notes : "", direction, format, partnerId: pair ? partner : null,
                extraIds: format === "dialogue" ? extras.filter(Boolean) : [], audienceId: format === "dialogue" ? audienceId || null : null, deep: format === "conversation" && deep }))}>
              {pending ? (format === "dialogue" ? "Writing, editing, rewriting… (up to 1½ minutes)" : "Writing…") : pair ? (format === "dialogue" ? `Write the carousel (${[who, partner, ...extras].filter(Boolean).map(nameOf).join(", ")})` : `Write ${nameOf(who)} and ${partner && partner !== who ? nameOf(partner) : "…"} talking`) : `Write it as ${nameOf(who)}`}
            </button>
            {format === "conversation" ? (
              <label className="flex items-center gap-2 text-xs text-muted">
                <input type="checkbox" checked={deep} onChange={(e) => setDeep(e.target.checked)} />
                Deeper arguments (Claude Sonnet, about 5¢ instead of under 1¢)
              </label>
            ) : format === "carousel" ? <span className="text-xs text-muted">One AI call (Claude Haiku, well under 1¢ from the film&apos;s AI budget).</span>
              : <span className="text-xs text-muted">Nothing is published or scheduled. You review and edit every draft.</span>}
          </div>
        </section>
      )}
      <AudienceBuilder projectId={projectId} canEdit={canEdit} audiences={audiences} pending={pending} run={run} />
      {msg && <p role={msg.kind === "error" ? "alert" : "status"} className={`text-sm ${msg.kind === "error" ? "text-danger" : "text-muted"}`}>{msg.text}</p>}

      <section className="flex flex-col gap-4" aria-labelledby="posts-h">
        <h2 id="posts-h" className="text-lg font-medium">Posts</h2>
        {posts.length === 0 ? <p className="text-sm text-muted">None yet.</p>
          : posts.map((p) => <PostCard key={p.id} projectId={projectId} canEdit={canEdit} post={p}
              author={p.format !== "carousel" && p.partner_id ? listNames([p.character_id, p.partner_id, ...(p.extra_ids ?? [])].map(nameOf)) : nameOf(p.character_id)} pending={pending} run={run} />)}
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
  const duet = post.format === "dialogue";
  const initial = () => [...post.slides.map((s) => s.text), ...(duet ? [post.voice.caption ?? ""] : [])];
  const [texts, setTexts] = useState(initial);
  const blocked = post.checks.some((c) => !c.ok && c.block);
  const status = post.status === "approved" ? "Approved" : post.status === "rejected" ? "Set aside" : "Draft";
  return (
    <article className={`panel flex flex-col gap-3 p-5 ${post.status === "rejected" ? "opacity-60" : ""}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-medium">{post.format !== "carousel" ? `${author} talk about` : `${author} on`}: {post.story.headline}</h3>
        <span className="text-xs text-muted">{status} · {post.story.standing_label}{post.voice.speakers ? ` · ${post.voice.speakers.map((x) => `${x.name}${x.stress ? ` ${x.stress.toLowerCase()}` : ""}`).join(", ")}` : post.voice.stress ? ` · written while ${post.voice.stress.toLowerCase()}` : ""} · {ago(post.created_at)}</span>
      </div>
      {duet ? <DuetBody post={post} editing={editing} texts={texts} setTexts={setTexts} /> : post.format === "conversation" ? (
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
      {duet ? <Editorial post={post} /> : <DrewOn post={post} author={author} />}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <button type="button" className="btn min-h-9" onClick={() => copy(duet ? duetText(post.slides as DuetSlide[], post.voice.caption ?? "", post.voice.source_note) : post.format === "conversation" ? conversationText(post.slides as Turn[], post.voice) : carouselText(post.slides as Slide[]))}>Copy all</button>
        {canEdit && (editing ? (
          <>
            <button type="button" className="btn-primary min-h-9" disabled={pending}
              onClick={() => { run(() => editPost({ projectId, postId: post.id, texts, version: post.version })); setEditing(false); }}>Save and check</button>
            <button type="button" className="btn min-h-9" onClick={() => { setTexts(initial()); setEditing(false); }}>Cancel</button>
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
        {post.model && !duet && <span className="text-[11px] text-muted">{post.format === "conversation" ? "Written with" : "Slides 1–3 from the reports; 4–5 written with"} {/sonnet/i.test(post.model) ? "Claude Sonnet" : /haiku/i.test(post.model) ? "Claude Haiku" : post.model}.</span>}
      </div>
    </article>
  );
}

/** A news carousel: the publishable copy (slides, caption, alt text), kept apart from the editorial notes. */
function DuetBody({ post, editing, texts, setTexts }: { post: PostRow; editing: boolean; texts: string[]; setTexts: (f: (t: string[]) => string[]) => void }) {
  const slides = post.slides as DuetSlide[];
  const cap = slides.length;
  const lastContext = slides.map((x) => x.role).lastIndexOf("context");
  const set = (i: number, v: string) => setTexts((t) => t.map((x, j) => (j === i ? v : x)));
  return (
    <div className="flex flex-col gap-3">
      <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {slides.map((s, i) => (
          <li key={i} className={`flex min-h-40 flex-col gap-2 border p-3 ${s.role === "line" ? "border-line bg-panel-2" : s.role === "context" || s.role === "news" ? "border-dashed border-line bg-panel" : "border-line bg-panel"}`}>
            <div className="flex items-center justify-between gap-2">
              <span className="eyebrow text-[10px]">{i + 1} · {s.role === "line" ? s.name : DUET_LABEL[s.role]}{s.role === "context" ? " (narration)" : ""}</span>
              {!editing && <button type="button" className="text-[11px] text-accent underline" onClick={() => copy(s.text)}>Copy</button>}
            </div>
            {editing && s.role !== "news" ? (
              <>
                <textarea className="field min-h-28 flex-1 text-sm" value={texts[i]} maxLength={2000} onChange={(e) => set(i, e.target.value)} aria-label={`Slide ${i + 1}`} />
                <span className={`text-[10px] ${texts[i].trim().length > DUET_LIMIT[s.role] ? "text-danger" : "text-muted"}`}>{texts[i].trim().length} / {DUET_LIMIT[s.role]}</span>
              </>
            ) : <p className={`whitespace-pre-wrap ${s.role === "hook" || s.role === "question" ? "text-base font-medium" : "text-sm"}`}>{s.text}</p>}
            {editing && s.role === "news" && <span className="text-[10px] text-muted">Built from the source; not editable.</span>}
            {i === lastContext && post.voice.source_note && <p className="mt-auto border-t border-line pt-2 text-[10px] text-muted">{post.voice.source_note}</p>}
          </li>
        ))}
      </ol>
      <div className="flex flex-col gap-1 border border-line p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="eyebrow text-[10px]">Caption</span>
          {!editing && <button type="button" className="text-[11px] text-accent underline" onClick={() => copy(post.voice.caption ?? "")}>Copy</button>}
        </div>
        {editing ? <textarea className="field min-h-32 text-sm" value={texts[cap] ?? ""} maxLength={3000} onChange={(e) => set(cap, e.target.value)} aria-label="Caption" />
          : <p className="whitespace-pre-wrap text-sm">{post.voice.caption}</p>}
      </div>
      {!!post.voice.sources?.length && (
        <div className="flex flex-col gap-0.5 text-xs">
          <span className="eyebrow text-[10px]">Sources · {post.story.standing_label}</span>
          {post.voice.sources.map((x, i) => (
            <span key={i}>{x.outlets.join(", ")} · {x.date}{x.url ? <> · <a className="text-accent underline" href={x.url} target="_blank" rel="noreferrer">link</a></> : null}</span>
          ))}
        </div>
      )}
      {!!post.voice.alt_text?.length && (
        <details className="text-xs">
          <summary className="cursor-pointer text-muted">Alt text ({post.voice.alt_text.length} slides)</summary>
          <ol className="mt-2 flex list-decimal flex-col gap-1 pl-5">{post.voice.alt_text.map((t, i) => <li key={i}>{t.replace(/^Slide \d+ of \d+\. /, "")}</li>)}</ol>
        </details>
      )}
    </div>
  );
}

const SCORE_LABEL: Record<string, string> = { audience: "Fit for the audience", context: "Context first", fidelity: "Character fidelity", conversation: "Natural conversation", tension: "Tension", clarity: "Clarity", pacing: "Pacing" };

/** Not for publishing: who wrote what, each character's goal, the turn, and Claude's critique. */
function Editorial({ post }: { post: PostRow }) {
  const v = post.voice;
  const c = v.critique;
  return (
    <div className="flex flex-col gap-2 border-l-2 border-accent/50 pl-3 text-xs">
      <p className="eyebrow text-[10px]">Editorial notes · not part of the post</p>
      {!!v.trail?.length && (
        <ol className="flex flex-col gap-0.5">
          {v.trail.map((t, i) => <li key={i}><span className="font-medium">{t.step}</span>: {t.provider} {t.model}{t.note ? ` · ${t.note}` : ""}</li>)}
        </ol>
      )}
      {v.audience !== undefined && <p><span className="text-muted">Audience: </span>{v.audience?.name ?? "No specific audience"}</p>}
      {!!v.ideas?.length && <p><span className="text-muted">Principal ideas found: </span>{v.ideas.join(" · ")}</p>}
      {v.tension && <p><span className="text-muted">Central tension: </span>{v.tension}</p>}
      {v.roles?.length ? v.roles.map((x) => (
        <p key={x.name}><span className="text-muted">{x.name}: </span>{x.purpose}{x.goal ? <span className="text-muted"> · wants: {x.goal}</span> : null}</p>
      )) : v.aims?.filter((x) => x.aim).map((x) => <p key={x.name}><span className="text-muted">{x.name}&apos;s goal: </span>{x.aim}</p>)}
      {v.temperature && <p><span className="text-muted">The turn: </span>{v.temperature}</p>}
      {v.direction && <p><span className="text-muted">Your direction: </span>{v.direction}</p>}
      {v.source_notes && <p><span className="text-muted">Source notes: </span>{v.source_notes}</p>}
      {c && (
        <div className="flex flex-col gap-1">
          <p className="font-medium">Claude&apos;s edit of the first draft{v.audience ? ` for ${v.audience.name}` : ""}</p>
          <p className="text-muted">{CRITIQUE_KEYS.filter((k) => c.scores[k] !== undefined).map((k) => `${SCORE_LABEL[k]} ${c.scores[k]}/5`).join(" · ")}</p>
          {c.notes.length > 0 && <ul className="flex list-disc flex-col gap-1 pl-4">{c.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
          {c.hook_strategy && <p><span className="text-muted">How to catch them: </span>{c.hook_strategy}</p>}
          {c.takeaway && <p><span className="text-muted">What they should understand: </span>{c.takeaway}</p>}
          {c.revision_brief && <p><span className="text-muted">Brief for the final version: </span>{c.revision_brief}</p>}
        </div>
      )}
      {!!v.first_draft?.length && (
        <details>
          <summary className="cursor-pointer text-muted">First draft, before Claude&apos;s edit</summary>
          <ol className="mt-2 flex list-decimal flex-col gap-1 pl-5">{v.first_draft.map((s, i) => <li key={i}>{s.role === "line" ? `${s.name}: ` : ""}{s.text}</li>)}</ol>
        </details>
      )}
      {v.drew_on && <p className="text-muted">Sent to the models: only the selected characters&apos; packets (profile, Development Notes, current state, the reaction rules relevant to this story, connections), the story, your notes and {Number(v.drew_on.related_stories)} related World stories.</p>}
    </div>
  );
}

/** Audiences: who posts are for. Claude edits every news carousel for the one selected. */
function AudienceBuilder({ projectId, canEdit, audiences, pending, run }: {
  projectId: string; canEdit: boolean; audiences: Audience[]; pending: boolean; run: (f: () => Promise<R>) => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [profile, setProfile] = useState("");
  const edit = (a: Audience | null) => { setOpen(a?.id ?? "new"); setName(a?.name ?? ""); setProfile(a?.profile ?? ""); };
  return (
    <details className="panel p-5">
      <summary className="cursor-pointer text-lg font-medium">Audiences <span className="text-sm font-normal text-muted">({audiences.length})</span></summary>
      <div className="mt-3 flex flex-col gap-3">
        <p className="text-xs text-muted">Who your posts are for. Claude edits each news carousel for the audience you pick and writes the brief for the final version.
          A profile guides how things are explained; its figures are never put into a post unless the story&apos;s own sources contain them.</p>
        {audiences.map((a) => (
          <div key={a.id} className="border border-line p-3">
            {open === a.id ? null : (
              <>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-medium">{a.name}</p>
                  {canEdit && (
                    <span className="flex gap-3 text-xs">
                      <button type="button" className="text-accent underline" onClick={() => edit(a)}>Edit</button>
                      <button type="button" className="text-muted underline" disabled={pending} onClick={() => run(() => archiveAudience({ projectId, id: a.id }))}>Remove</button>
                    </span>
                  )}
                </div>
                <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-xs text-muted">{a.profile}</p>
              </>
            )}
            {open === a.id && form()}
          </div>
        ))}
        {canEdit && (open === "new" ? <div className="border border-line p-3">{form()}</div>
          : <button type="button" className="self-start text-sm text-accent underline" onClick={() => edit(null)}>+ Add an audience</button>)}
      </div>
    </details>
  );
  function form() {
    return (
      <div className="flex flex-col gap-2">
        <input className="field text-sm" placeholder="Name, e.g. General Population" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} aria-label="Audience name" />
        <textarea className="field min-h-64 text-sm" maxLength={AUDIENCE_PROFILE_MAX} placeholder="Who they are, what they already know and picture, what they care about, what would make them stop scrolling, what loses them."
          value={profile} onChange={(e) => setProfile(e.target.value)} aria-label="Audience profile" />
        <span className="text-[10px] text-muted">{profile.length} / {AUDIENCE_PROFILE_MAX}</span>
        <div className="flex gap-2">
          <button type="button" className="btn-primary min-h-9" disabled={pending}
            onClick={() => { run(() => saveAudience({ projectId, id: open === "new" ? null : open, name, profile })); setOpen(null); }}>Save audience</button>
          <button type="button" className="btn min-h-9" onClick={() => setOpen(null)}>Cancel</button>
        </div>
      </div>
    );
  }
}
