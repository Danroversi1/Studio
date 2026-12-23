import test from "node:test";
import assert from "node:assert/strict";
import { runJudgment } from "../../lib/ai/judgment-run";
import { reasoningCast } from "../../lib/characters/reasoning-cast";
import { readingJob } from "../../lib/characters/reasoning-job";
import { previewEncounter } from "../../lib/characters/reasoning-preview";
import type { Proposal, ReadingRequest, ReasoningEncounter } from "../../lib/characters/reasoning-types";

const project = "film", day = 2;
const members = ["Nia", "Teo", "Jo", "Kim", "Lee"].map((name, i) => ({
  project_id: project, name, id: String(i), metadata: { cast_role: i === 1 ? "featured" : "supporting" },
}));
const approvals = members.map(({ id }, i) => ({
  project_id: i === 2 ? "elsewhere" : project, character_id: id, revision: 3, day: i === 4 ? 3 : 1,
  status: i === 3 ? "draft" : "approved", knows: "Fact " + id, suspects: null, concealed: "DIRECTOR",
  rules: ["Ask first", "Explain the mistake", "Invite a test", "State the cost", "Private tendency " + id],
}));
const stress = { project_id: project, character_id: "0", day, d_stress: 5 };
const cast = reasoningCast(project,day,members,approvals,[{ ...stress, start_stress: 62 }],
  [stress, { ...stress, project_id: "elsewhere", d_stress: -80 }, { ...stress, day: 3, d_stress: -70 }]);
const event: ReasoningEncounter = {
  project, witnessed: "Teo asked how to check the result.", signal: "ambiguous",
  sides: [
    { id: "0", revision: 3, standing: "peer", reading: "I can be candid.", history: "I missed a flaw.", aim: "Find it first.", outlook: "guarded" },
    { id: "1", revision: 3, standing: "peer", reading: "PARTNER_READING", history: "PARTNER_HISTORY", aim: "PARTNER_AIM", outlook: "guarded" },
  ],
};
const req: ReadingRequest = {
  project, day, witnessed: event.witnessed, signal: event.signal, self: event.sides[0],
  partner: { id: "1", revision: 3 }, name: "Nia", partnerName: "Teo", stress: 67,
};
const data = { project, day, cast, available: true };
const proposal: Proposal = {
  interpretation: "I think Teo is giving me a chance to find the mistake.",
  why: "The request for a check reminded me of the flaw I missed.",
  question: "Does Nia ask for a second test or wait?", rule: 3, nextMove: "test", evidence: ["witnessed","history"],
};

test("The page uses only this film’s current approvals and through-day stress, with unknown stress outside tracking", () => {
  assert.deepEqual(cast.map(m => [m.name, m.stress]), [["Nia",67], ["Teo",null]]);
  assert.doesNotMatch(JSON.stringify(cast),/DIRECTOR|elsewhere/);
  const [first,second] = previewEncounter(cast,event);
  assert.equal(first.nextOutlook, "strained");
  assert.equal(second.nextOutlook, "guarded");
  assert.equal(JSON.parse(second.prompt.user).evidence.stress, "Unknown");
  assert.ok(!second.prompt.evidence.includes("stress"));
  assert.deepEqual(reasoningCast(project,day,members,[...approvals,approvals[0]],[],[]).map(m => m.name), ["Teo"]);
});

test("The server reconstructs the same perspective as the desk without trusting a client menu, evidence or rules", () => {
  const forged = { ...req, rules: ["FORGED"], partner: event.sides[1],
    self: { ...req.self, allowed: ["decide"], nextOutlook: "open", knowledge: {knows: "FORGED"} } };
  const job = readingJob(data,forged);
  const [first] = previewEncounter(cast,event);
  assert.deepEqual(job.input, JSON.parse(first.prompt.user));
  assert.equal(job.system, first.prompt.system);
  assert.doesNotMatch(JSON.stringify(job), /FORGED|PARTNER_|DIRECTOR|Fact 1|Private tendency 1|"decide"/);
  assert.deepEqual(job.parse(proposal),proposal);
  assert.throws(() => job.parse({ ...proposal, nextMove: "decide" }));
  assert.throws(() => job.parse({ ...proposal, evidence: ["witnessed","suspects"] }));
  assert.throws(() => job.parse({ ...proposal, nextOutlook: "open" }));
});

test("Stale approvals, identity, stress, budget or day stop the draft before a reservation", () => {
  for (const patch of [{ project: "changed" }, { day: 1 }, { available: false }, { cast: [] }])
    assert.throws(() => readingJob({ ...data, ...patch },req));
  for (const patch of [{ stress: 0 }, { name: "Different" }, { partnerName: "Different" },
    { self: { ...req.self, revision: 2 } }, { partner: { ...req.partner, revision: 2 } },
    { partner: req.self }, { witnessed: " " }]) assert.throws(() => readingJob(data,{ ...req, ...patch }));
});

function services() {
  const session = { uid: "director", director: true, openDay: day, available: true };
  const calls: string[] = [];
  const receipts: unknown[] = [];
  const response = { text: JSON.stringify(proposal), complete: true, usage: { input_tokens: 1000, output_tokens: 130 } };
  const api = {
    async session() { return session; },
    async reserveReading() { calls.push("reserve"); return true; },
    async generate() { calls.push("generate"); return response; },
    async bill(r: unknown) { calls.push("receipt"); receipts.push(r); },
  };
  return { api, session, calls, receipts, response };
}

test("The private judge requires a successful fresh reservation before a single reading", async () => {
  const job = readingJob(data, req);
  for (const reserveReading of [undefined, async () => false, async () => { throw Error("Unavailable"); }]) {
    const { api, calls } = services();
    await assert.rejects(runJudgment(job, { ...api, reserveReading }));
    assert.deepEqual(calls,[]);
  }
  for (const patch of [{ director: false }, { available:false }, { uid: "" }, { openDay: day+1 }]) {
    const { api, session, calls } = services();
    Object.assign(session,patch);
    await assert.rejects(runJudgment(job, api));
    assert.deepEqual(calls,[]);
  }
  for (const patch of [{ input: "X".repeat(25000) }, { maxTokens: 801 }, { system: "X".repeat(32000) }]) {
    const { api, calls } = services();
    await assert.rejects(runJudgment({ ...job, ...patch },api));
    assert.deepEqual(calls,[]);
  }
});

test("One reservation and usage receipt per attempt, no prose in receipts and no retries on bad replies", async () => {
  const job = readingJob(data,req);
  for (const ok of [true, false]) {
    const { api, calls, receipts, response } = services();
    if (ok) assert.deepEqual(await runJudgment(job,api), proposal);
    else {
      response.text = JSON.stringify({ ...proposal, nextMove: "decide" });
      await assert.rejects(runJudgment(job,api));
    }
    assert.deepEqual(calls,["reserve","generate","receipt"]);
    assert.equal(receipts.length,1);
    assert.doesNotMatch(JSON.stringify(receipts), /Nia|Teo|mistake|Fact|PARTNER/);
    assert.match(JSON.stringify(receipts), /private_character_reading/);
    assert.equal((receipts[0] as { p_ok: boolean }).p_ok, ok);
  }
});

test("An approved research peer cannot gain authority by editing the scratch request, in either direction", () => {
  const framed = reasoningCast(project,day,members,approvals,[{...stress,start_stress:62}],[stress],[{
    project_id: project, kind: "research", hub_id: "1", other_id: "0", hub_revision: 3, other_revision: 3,
    concern_id: "PRIVATE_ID", revision: 7, policy: {
      hub: { rule: 1, outlook: "open", behavior: "explain", knowledge: "conceals" },
      other: { rule: 2, outlook: "guarded", behavior: "challenge", knowledge: "knows" },
    },
  }]);
  const current = { ...data, cast: framed };
  assert.deepEqual(framed[0].relationships, [{ partner: "1", standing: "peer", revision: 7, outlook: "guarded" }]);
  assert.doesNotMatch(JSON.stringify(framed), /PRIVATE_ID|explain|challenge/);
  const self = { ...req.self, frameRevision: 7 };
  assert.doesNotThrow(() => readingJob(current,{ ...req, self }));
  assert.throws(() => readingJob(current,req));
  assert.throws(() => readingJob(data,{ ...req, self }));
  assert.throws(() => readingJob(current,{ ...req, self: { ...self, frameRevision: 6 } }));
  assert.throws(() => readingJob(current,{ ...req, self: { ...self, standing: "authority" } }));
  const partner = { ...event.sides[1], frameRevision: 7 };
  assert.throws(() => previewEncounter(framed, { ...event, sides: [{ ...partner, standing: "authority" }, self] }));
  const pair = previewEncounter(framed, { ...event, sides: [partner, self] });
  assert.ok(pair.every(p => p.prompt.allowed.includes("test") && !p.prompt.allowed.includes("decide")));
});
