// News carousels (OpenAI drafts, Claude edits): shape, code-built news slide and caption,
// checks, the context packet, manual stories, and the OpenAI connection's error handling.
import { test } from "node:test";
import assert from "node:assert/strict";
import { groupStories } from "../../lib/knowledge/stories";
import { blocked, bundleOf } from "../../lib/posts/carousel";
import { altText, assembleDuet, buildCaption, checkDuet, duetText, FICTION_LABEL, manualBundle, readCritique, readDraft, sourceLine } from "../../lib/posts/duet";
import { packet, type PostContext } from "../../lib/posts/correlate";
import { errorKind, openaiConfigured, openaiCostUsd, openaiSettings, openaiText, OpenAIError, outputText } from "../../lib/ai/openai";

const T = "2026-12-04T10:00:00Z";
const item = (id: string, title: string, outlet: string) => ({ id, title: `${title} - ${outlet}`, url: null, outlet, published_at: T, retrieved_at: T });
const b = bundleOf(groupStories([item("a", "Jensen Huang lost his security clearance, official says", "The Hill"), item("b", "Jensen Huang lost his security clearance, official says", "NBC News"),
  item("c", "Official: Jensen Huang security clearance lost, not reinstated", "CBS News")])[0]);
const J = { id: "j", name: "Johnny" }, A = { id: "a", name: "Armand" }, I = { id: "i", name: "Ilya" };
const DRAFT = { hook: "The person who runs the world's AI chip supply just lost access to the government's most sensitive labs.",
  context: ["Nvidia's CEO held a Q-level security clearance, the kind that opens Energy Department nuclear labs. It ended when he resigned in November and wasn't restored when he returned as CEO.",
    "Clearance holders must report close foreign contacts. He has said it was active during an affair with a woman suspected of links to Chinese intelligence."],
  lines: [
  { speaker: "A", text: "Everyone reads this as a scandal. I read it as a control that worked exactly as designed, which should worry us more." },
  { speaker: "B", text: "Worked? It caught him after he'd already left." },
  { speaker: "A", text: "And nobody priced that in. Including me." },
  { speaker: "B", text: "You signed your release with less." }],
  question: "When access is the product, who audits the person holding it?", caption: "Two people who build the thing, arguing about who gets to hold the keys.",
  cast: [{ speaker: "A", purpose: "the safety researcher who sees the pattern", goal: "get Armand to admit the risk is structural" }, { speaker: "B", purpose: "the ambitious executive", goal: "keep the launch from being questioned" }],
  tension: "Whether trust in individuals can carry the weight of access to frontier compute.", turn: "Line 4: Armand makes it personal." };

test("reads a draft and assembles hook, context, lines, question", () => {
  const d = readDraft(`Here you go: ${JSON.stringify(DRAFT)}`)!;
  const s = assembleDuet(d, [J, A]);
  assert.deepEqual(s.map((x) => x.role), ["hook", "context", "context", "line", "line", "line", "line", "question"]);
  assert.deepEqual(s.filter((x) => x.role === "line").map((x) => x.name), ["Johnny", "Armand", "Johnny", "Armand"]);
  assert.match(sourceLine(b), /^Source: .*first reported Dec 4, 2026\. Reported by several outlets\.$/);
  const caption = buildCaption(d.caption, b, "Follow for more.");
  assert.ok(caption.includes(FICTION_LABEL) && caption.includes("Source: ") && caption.endsWith("Follow for more."));
  const c = checkDuet(s, caption, b, ["The Hill", "NBC News", "CBS News", "Reuters"], ["j", "a"]);
  assert.equal(c.filter((x) => !x.ok).length, 0, JSON.stringify(c.filter((x) => !x.ok)));
  const alt = altText(s, sourceLine(b));
  assert.match(alt[1], /^Slide 2 of 8\. Context: Nvidia/);
  assert.match(alt[2], /Source: /, "the source line is read with the last context slide");
  assert.match(alt[3], /^Slide 4 of 8\. Johnny says: /);
  assert.match(duetText(s, caption, sourceLine(b)), /Slide 2 · Context[\s\S]*\[source line\] Source:[\s\S]*— Caption —[\s\S]*— Alt text —/);
  assert.equal(d.cast[0].purpose, "the safety researcher who sees the pattern");
});

test("three or four characters; everyone selected must speak", () => {
  const three = { ...DRAFT, lines: [...DRAFT.lines, { speaker: "C", text: "You're both assuming the lab was the risk. Follow the export licenses." }],
    cast: [...DRAFT.cast, { speaker: "C", purpose: "the outside researcher who changes the frame", goal: "move the debate to exports" }] };
  const d = readDraft(JSON.stringify(three), 3)!;
  const s = assembleDuet(d, [J, A, I]);
  assert.deepEqual([...new Set(s.filter((x) => x.role === "line").map((x) => x.name))], ["Johnny", "Armand", "Ilya"]);
  const cap = buildCaption(d.caption, b, "Follow.");
  assert.equal(blocked(checkDuet(s, cap, b, [], ["j", "a", "i"])), false);
  assert.equal(readDraft(JSON.stringify(DRAFT), 3), null, "a selected character who never speaks is a broken draft");
  const two = assembleDuet(readDraft(JSON.stringify(DRAFT))!, [J, A]);
  assert.equal(checkDuet(two, cap, b, [], ["j", "a", "i"]).find((x) => x.id === "cast")!.ok, false);
});

test("rejects drafts with the wrong shape", () => {
  assert.equal(readDraft(JSON.stringify({ ...DRAFT, lines: DRAFT.lines.slice(0, 2) })), null);
  assert.equal(readDraft(JSON.stringify({ ...DRAFT, lines: [...DRAFT.lines, { speaker: "C", text: "x" }] })), null, "C isn't selected in a pair");
  assert.equal(readDraft(JSON.stringify({ ...DRAFT, hook: "" })), null);
  assert.equal(readDraft(JSON.stringify({ ...DRAFT, context: [] })), null, "context comes before any dialogue");
  assert.equal(readDraft(JSON.stringify({ ...DRAFT, context: ["a", "b", "c", "d"] })), null, "three context slides at most");
});

test("checks block promotion, unreported outlets, one voice only, a missing fiction label", () => {
  const d = readDraft(JSON.stringify(DRAFT))!;
  const cap = buildCaption(d.caption, b, "Follow.");
  const mk = (lines: { speaker: string; text: string }[]) => assembleDuet({ ...d, lines: lines as typeof d.lines }, [J, A]);
  assert.equal(blocked(checkDuet(mk([...DRAFT.lines.slice(0, 3), { speaker: "B", text: "Follow us for more." }]), cap, b, [])), true);
  assert.equal(blocked(checkDuet(mk([{ speaker: "A", text: "Reuters has it differently." }, ...DRAFT.lines.slice(1)]), cap, b, ["Reuters"])), true);
  assert.equal(blocked(checkDuet(mk(DRAFT.lines.map((l) => ({ ...l, speaker: "A" }))), cap, b, [])), true);
  assert.equal(blocked(checkDuet(mk(DRAFT.lines), "No label here.", b, [])), true);
  const flat = checkDuet(mk(DRAFT.lines.map((l, i) => ({ ...l, text: i ? "Exactly, it is reportedly unconfirmed, allegedly." : l.text }))), cap, b, []);
  assert.equal(flat.find((x) => x.id === "agreement")!.ok, false);
  assert.equal(flat.find((x) => x.id === "caveats")!.ok, false);
  const ctxOutlet = assembleDuet({ ...d, context: ["Reuters says the clearance was revoked."] }, [J, A]);
  assert.equal(blocked(checkDuet(ctxOutlet, cap, b, ["Reuters"])), true, "context slides are checked too");
});

test("Claude's critique: revise only with a brief; scores are bounded", () => {
  const c = readCritique(JSON.stringify({ verdict: "revise", scores: { context: 2, fidelity: 9, conversation: 2 }, notes: ["Line 2 could be anyone."], revision_brief: "Make line 2 Armand's." }))!;
  assert.equal(c.verdict, "revise");
  assert.equal(c.scores.fidelity, 5);
  assert.equal(c.scores.context, 2);
  assert.equal(c.scores.tension, 3);
  assert.equal(readCritique(JSON.stringify({ verdict: "revise", notes: [], revision_brief: "" }))!.verdict, "approve");
});

test("a typed-in story becomes a bundle with its standing", () => {
  const m = manualBundle({ headline: "Jensen Huang lost his security clearance", sources: [{ outlet: "The Hill", url: "https://thehill.com/x", date: "2026-12-04" }, { outlet: "CBS News" }, { outlet: " " }], notes: "Revoked in November." }, new Date(T))!;
  assert.equal(m.standing, "reported");
  assert.deepEqual(m.outlets, ["The Hill", "CBS News"]);
  assert.equal(m.first.slice(0, 10), "2026-12-04");
  assert.match(m.key, /^manual:/);
  assert.equal(manualBundle({ headline: "Jensen Huang lost his security clearance", sources: [{ outlet: "Blog" }] })!.standing, "single");
  assert.equal(manualBundle({ headline: "short", sources: [{ outlet: "X" }] }), null);
  assert.equal(manualBundle({ headline: "A long enough headline", sources: [] }), null);
});

test("the context packet keeps only what bears on the story and the pairing", () => {
  const c: PostContext = { profile: { beliefs: "x" },
    reaction_rules: ["When gardening comes up, Johnny relaxes.", "When a security clearance is questioned, Johnny becomes more stressed.", ...Array.from({ length: 10 }, (_, i) => `When topic${i} happens, Johnny shrugs.`), "When Jensen Huang is in the news, Johnny pays attention."],
    coverage: { pays_attention_to: [], avoids: [], this_story_reached_them: false, reached_them_recently: [{ headline: "Bake-off results", outlet: "BBC", day: "2026-12-04" }, { headline: "Huang clearance questions grow", outlet: "CNN", day: "2026-12-04" }] },
    how_recent_news_sat_with_them: [], related_world_stories: [], own_knowledge: [], accepted_impressions: [],
    connections: ["Johnny — mentor of — Marie", "Johnny — reports to — Armand", "Johnny — friend of — Ilya", "Johnny — rival of — Jacques", "Johnny — knows — Mr. X"] };
  const p = packet(c, "Jensen Huang lost his security clearance", "Armand");
  assert.equal(p.reaction_rules.length, 4);
  assert.ok(p.reaction_rules[0].includes("security clearance") || p.reaction_rules[0].includes("Jensen Huang"));
  assert.deepEqual(p.coverage.reached_them_recently.map((x) => x.outlet), ["CNN"]);
  assert.equal(p.connections[0], "Johnny — reports to — Armand");
  assert.equal(p.connections.length, 4);
});

test("OpenAI connection: settings, cost, reading the answer, clear errors", async () => {
  assert.equal(openaiConfigured({}), false);
  assert.deepEqual(openaiSettings({}), { model: "gpt-6.2-sol", maxOutputTokens: 3000 });
  assert.deepEqual(openaiSettings({ OPENAI_POST_MODEL: "gpt-6-luna", OPENAI_POST_MAX_OUTPUT_TOKENS: "99999" }), { model: "gpt-6-luna", maxOutputTokens: 8000 });
  assert.equal(openaiCostUsd("gpt-6.2-sol", { input_tokens: 4000, output_tokens: 1500 }), 0.023);
  assert.equal(openaiCostUsd("something-new", { input_tokens: 1000, output_tokens: 1000 }), 0.06, "unknown models are charged at the dearest rate");
  assert.equal(outputText({ output: [{ type: "reasoning" }, { type: "message", content: [{ type: "output_text", text: "{\"a\":1}" }] }] }), "{\"a\":1}");
  assert.equal(errorKind(401, "invalid_api_key", ""), "bad_key");
  assert.equal(errorKind(429, "insufficient_quota", ""), "quota");
  assert.equal(errorKind(429, "rate_limit_exceeded", ""), "rate_limit");
  await assert.rejects(openaiText({ instructions: "x", input: "y" }, { env: {} }), (e: OpenAIError) => e.kind === "not_configured" && /OPENAI_API_KEY/.test(e.message));
  const reply = (status: number, body: unknown) => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
  const env = { OPENAI_API_KEY: "sk-test" };
  await assert.rejects(openaiText({ instructions: "x", input: "y" }, { env, fetchImpl: reply(429, { error: { code: "insufficient_quota" } }) }), (e: OpenAIError) => e.kind === "quota");
  await assert.rejects(openaiText({ instructions: "x", input: "y" }, { env, fetchImpl: reply(200, { status: "incomplete", output: [], usage: { input_tokens: 5, output_tokens: 9 } }) }), (e: OpenAIError) => e.kind === "truncated" && e.usage.output_tokens === 9);
  const ok = await openaiText({ instructions: "x", input: "y" }, { env, fetchImpl: reply(200, { status: "completed", output: [{ type: "message", content: [{ type: "output_text", text: "hi" }] }], usage: { input_tokens: 1000, output_tokens: 100 } }) });
  assert.deepEqual([ok.text, ok.model, ok.costUsd], ["hi", "gpt-6.2-sol", 0.003]);
});

test("audiences: cleaned, described to the editor, never a source of facts", async () => {
  const { cleanAudience, audienceBlock, defaultAudienceId } = await import("../../lib/posts/audience");
  assert.equal(cleanAudience("G", "x".repeat(30)), null);
  assert.equal(cleanAudience("General Population", "short"), null);
  assert.deepEqual(cleanAudience("  General   Population ", "People who meet AI daily.\r\n\n\n\nThey doubt they can spot it."), { name: "General Population", profile: "People who meet AI daily.\n\nThey doubt they can spot it." });
  assert.match(audienceBlock({ name: "General Population", profile: "x" }), /NOT facts for the post/);
  assert.match(audienceBlock(null), /none selected/);
  assert.equal(defaultAudienceId([{ id: "a", name: "A", profile: "" }, { id: "b", name: "B", profile: "" }]), "a");
});

test("Claude's edit always yields a brief for the final version, with audience scoring", () => {
  const c = readCritique(JSON.stringify({ scores: { audience: 4, context: 3 }, notes: ["Slide 1 assumes they know Huang."], hook_strategy: "Start from the chip in their phone.", takeaway: "Access is granted to roles, not people.", brief: "Rewrite slide 1 around the phone." }))!;
  assert.equal(c.verdict, "revise");
  assert.equal(c.scores.audience, 4);
  assert.equal(c.hook_strategy, "Start from the chip in their phone.");
  assert.equal(c.revision_brief, "Rewrite slide 1 around the phone.");
  assert.equal(readDraft(JSON.stringify({ ...DRAFT, ideas: ["Clearances follow the role", "Unreported foreign contact"] }))!.ideas!.length, 2);
});
