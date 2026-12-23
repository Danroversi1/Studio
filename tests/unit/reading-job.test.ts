import test from "node:test";
import assert from "node:assert/strict";
import { encounterReader } from "../../lib/rehearsal/reading-job";
import type { EncounterObservation } from "../../lib/rehearsal/reading-types";
import type { Proposal } from "../../lib/characters/reasoning-types";

const slot = {
  id: "run", project: "film", generation: "group", day: 9, opening: 1, parent_id: "earlier",
  run_date: "2026-02-13", beat_version: 1,
};
const input: EncounterObservation = {
  day: slot.day, kind: "research", revision: 4, partner: "b", partnerRevision: 7, partnerName: "Tess",
  self: { project: slot.project, id: "a", revision: 2, name: "Lou", stress: 67 },
  standing: "peer", allowed: ["test", "pause"], outlook: "open", nextOutlook: "guarded",
  reading: "I thought I could ask for a favor.", history: "The last check failed.",
  aim: "Get a second opinion.", witnessed: "Tess set down the clipboard.", signal: "ambiguous",
};
const other: EncounterObservation = {
  ...input, self: { ...input.self, name: "Tess", id: "b", revision: 7 },
  partner: "a", partnerRevision: 2, partnerName: "Lou", history: "A private recollection.",
};
const proposal: Proposal = {
  interpretation: "Maybe Tess wants me to check it myself.",
  why: "That clipboard reminds me of the failed check.",
  question: "Does Lou suggest repeating the test?", nextMove: "test", rule: 2, evidence: ["witnessed","history"],
};

function fixture() {
  const grant = {
    uid: "authorizing-director", rules: ["Wait a moment", "Challenge assumptions", "Test it", "Speak up", "Take a walk"],
    knows: "The shift ends soon.", suspects: "", concealed: "PRIVATE", unknown: "PRIVATE",
  };
  const state = {
    time: 0, events: [] as string[], requests: [] as unknown[], prompts: [] as string[], bills: [] as unknown[],
    grant: grant as typeof grant | null, response: JSON.stringify(proposal),
    failReceipt: false, providerTimeout: false, failReserve: false, failStatus: false,
    status: "permission_missing" as unknown,
  };
  const read = encounterReader(slot, "lease", {
    async reserve(args, signal) {
      assert.equal(signal.aborted, false);
      state.events.push("reserve");
      state.requests.push(args);
      if (state.failReserve) throw Error("PRIVATE");
      return state.grant;
    },
    async denial(signal) {
      state.events.push("status");
      assert.equal(signal.aborted, false);
      if (state.failStatus) throw Error("PRIVATE");
      return state.status;
    },
    async generate(job, json, signal) {
      assert.equal(signal.aborted, false);
      state.events.push("generate");
      state.prompts.push(json);
      assert.equal(job.purpose, "character_reading");
      assert.equal(job.day, slot.day);
      if (state.providerTimeout) throw Error("PRIVATE");
      return { complete: true, text: state.response, usage: { input_tokens: 300, output_tokens: 110, extra: "PRIVATE" } };
    },
    async bill(receipt, signal) {
      assert.equal(signal.aborted, false);
      state.events.push("bill");
      state.bills.push(receipt);
      if (state.failReceipt) throw Error("PRIVATE");
    },
  }, () => state.time);
  return { state, read };
}

test("A scheduled reading sends only the observed act, permitted moves and the leased observer’s own context", async () => {
  const { state, read } = fixture();
  const wider = { ...input, other, ruleNotes: "PRIVATE" };
  const [first, duplicate] = await Promise.all([read(wider), read(input)]);
  assert.deepEqual(first, proposal);
  assert.equal(duplicate, null);
  assert.deepEqual(state.requests, [{
    p_run: slot.id, p_lease: "lease", p_kind: "research", p_revision: 4,
    p_actor: "a", p_partner: "b", p_actor_revision: 2, p_partner_revision: 7,
  }]);
  assert.deepEqual(state.events, ["reserve","generate","bill"]);
  assert.doesNotMatch(state.prompts[0], /PRIVATE|private recollection|lease|authorizing-director|film/);
  const prompt = JSON.parse(state.prompts[0]);
  assert.equal(prompt.evidence.history, input.history);
  assert.equal(prompt.evidence.witnessed, input.witnessed);
  assert.equal(prompt.evidence.knows, state.grant!.knows);
  assert.equal(prompt.evidence.suspects, "Unknown");
  assert.equal(prompt.rules[1].text, state.grant!.rules[1]);
  assert.deepEqual(prompt.permittedMoves.map((m: { code: string }) => m.code).sort(), ["pause","test"]);
  assert.doesNotMatch(JSON.stringify(state.bills), /PRIVATE|Tess|Lou|shift|clipboard/);
  assert.equal((state.bills[0] as {p_uid: string}).p_uid, state.grant!.uid);
  assert.deepEqual((state.bills[0] as {p_usage: unknown}).p_usage, { input_tokens: 300, output_tokens: 110 });
});

test("Ineligible observations and elapsed windows never reach the reservation or provider", async () => {
  const { state, read } = fixture();
  for (const patch of [{ day: 8 }, { self: { ...input.self, project: "another" } }, { standing: "authority" },
    { partner: "a" }, { revision: 0 }, { partnerRevision: 0 }, { allowed: ["decide"] }, { witnessed: " " }] as const)
    assert.equal(await read({ ...input, ...patch } as EncounterObservation), null);
  state.time = 35_000;
  assert.equal(await read(input), null);
  assert.deepEqual(state.events, []);
});

test("Missing permission, missing context, and malformed returns all fall back without repeating a request", async () => {
  for (const mode of ["no allowance", "bad rules", "wrong move", "timeout", "invalid JSON"] as const) {
    const { state, read } = fixture();
    if (mode === "no allowance") state.grant = null;
    if (mode === "bad rules") state.grant!.rules = [];
    if (mode === "wrong move") state.response = JSON.stringify({ ...proposal, nextMove: "ask" });
    if (mode === "timeout") state.providerTimeout = true;
    if (mode === "invalid JSON") state.response = "{";
    assert.equal(await read(input), null);
    assert.equal(await read(input), null);
    if (mode === "no allowance" || mode === "bad rules") assert.deepEqual(state.events, ["reserve"]);
    else {
      assert.deepEqual(state.events, ["reserve","generate","bill"]);
      assert.equal((state.bills[0] as {p_ok: boolean}).p_ok, false);
    }
  }
});

test("Each side is independent, but an uncertain billing receipt stops further spending even for queued sides", async () => {
  for (const fail of [true, false]) {
    const { state, read } = fixture();
    state.failReceipt = fail;
    const issues: string[] = [];
    const note = (code: string) => issues.push(code);
    const result = await Promise.all([read(input, note), read(other, note)]);
    assert.deepEqual(issues, fail ? ["receipt", "receipt"] : []);
    const attempt = ["reserve","generate","bill"];
    assert.deepEqual(result, fail ? [null,null] : [proposal,proposal]);
    assert.deepEqual(state.events, fail ? attempt : [...attempt,...attempt]);
  }
});

test("A declined reservation gets one bounded status lookup for the run, never a second attempt", async () => {
  for (const [status, expected] of [
    ["schedule_changed", "schedule_changed"], ["daily_exhausted", "daily_exhausted"],
    ["ready", "denied"], ["PRIVATE", "denied"], [{ issue: "PRIVATE" }, "denied"], [null, "denied"],
  ] as const) {
    const { state, read } = fixture();
    state.grant = null;
    state.status = status;
    state.failStatus = status === null;
    const issues: string[] = [];
    const note = (code: string) => issues.push(code);
    assert.deepEqual(await Promise.all([read(input, note), read(other, note)]), [null, null]);
    assert.deepEqual(issues, [expected, expected]);
    assert.deepEqual(state.events, ["reserve", "status", "reserve"]);
  }
});

test("A schedule diagnosis cannot decide the next side’s reservation", async () => {
  const { state, read } = fixture();
  const grant = state.grant;
  state.grant = null;
  const issues: string[] = [];
  const note = (code: string) => issues.push(code);
  assert.equal(await read(input, note), null);
  state.grant = grant;
  assert.deepEqual(await read(other, note), proposal);
  assert.deepEqual(issues, ["permission_missing"]);
  assert.deepEqual(state.events, ["reserve", "status", "reserve", "generate", "bill"]);
});

test("Transport failures, invalid replies and expired windows only report safe codes and never query permission", async () => {
  for (const [mode, expected] of [
    ["reservation", "unavailable"], ["provider", "unavailable"], ["wrong move", "invalid"],
    ["expired", "timeout"], ["no rules", "ineligible"],
  ] as const) {
    const { state, read } = fixture();
    if (mode === "reservation") state.failReserve = true;
    if (mode === "provider") state.providerTimeout = true;
    if (mode === "wrong move") state.response = JSON.stringify({ ...proposal, nextMove: "decide" });
    if (mode === "expired") state.time = 35_000;
    if (mode === "no rules") state.grant!.rules = [];
    const issues: string[] = [];
    assert.equal(await read(input, code => issues.push(code)), null);
    assert.deepEqual(issues, [expected]);
    assert.ok(!state.events.includes("status"));
  }
});
