import assert from "node:assert/strict";
import test from "node:test";
import { checkContent, firstDraft, reviewState, type RuleVersion } from "../../lib/characters/rule-review";

const row: RuleVersion = {
  project_id: "film", character_id: "a", revision: 2, profile_version: 3, day: 1, status: "draft",
  rules: ["Checks the log.", "Calls the crew.", "Revisits the route.", "Stays ashore.", "Asks for proof."],
  knowledge: {knows:"The ship sailed.", suspects:"Fog.", misbeliefs:"", conceals:"", unknown:"Where it went."},
};

test("Unknown and known information must be explicit. No invented secrets or mistakes are required.", () => {
  assert.equal(checkContent(row), null);
  for (const key of ["knows","unknown"]) {
    assert.ok(checkContent({...row,knowledge:{...row.knowledge,[key]:"  "}}));
  }
  assert.ok(checkContent({...row,knowledge:{...row.knowledge,suspects:"x".repeat(1001)}}));
  assert.ok(checkContent({...row,knowledge:{...row.knowledge,...{privateFlag:"extra"}}}));
});
test("Review keeps a short list of independently editable actions", () => {
  assert.ok(checkContent({...row,rules:row.rules.slice(1)}));
  assert.equal(checkContent({...row,rules:[...row.rules,"Six","Seven"]}), null);
  for (const line of ["","\t","one\ntwo","x".repeat(321)]) {
    assert.ok(checkContent({...row,rules:[...row.rules,line]}));
  }
  assert.ok(checkContent({...row,rules:[...row.rules,"Six","Seven","Eight"]}));
});
test("A changed character or story day needs a new draft even after approval", () => {
  for (const status of ["draft","approved"] as const) {
    const version = {...row,status};
    assert.equal(reviewState(version,3,1),status);
    assert.equal(reviewState(version,4,1),"outdated");
    assert.equal(reviewState(version,3,2),"outdated");
  }
});

const profile = {
  project_id:"film", entity_id:"a", version:3,
  confirmed:{ expertise:"Navigates by the stars.", fears:"Fog.\nRocks.", desires:"x".repeat(200), conceals:"Private." },
};

test("Only a selected character with a profile in this film and no prior review can start", () => {
  assert.equal(firstDraft("film","",1,[profile],[]), null);
  assert.equal(firstDraft("film","b",1,[profile],[]), null);
  assert.equal(firstDraft("other","a",1,[profile],[]), null);
  assert.equal(firstDraft("film","a",1,[profile],[row]), null);
  assert.equal(firstDraft("film","a",1,[profile],[{...row,status:"approved"}]), null);
});

test("Profile excerpts are labeled cues only. New rules and knowledge require director input", () => {
  const draft = firstDraft("film","a",2,[{...profile,entity_id:"b",confirmed:{expertise:"Elsewhere."}},profile],[]);
  assert.ok(draft);
  assert.equal(draft.issue, null);
  assert.deepEqual(draft.cues, [
    {label:"Work",text:"Navigates by the stars."},
    {label:"Wants",text:"x".repeat(159)+"…"},
    {label:"Fears",text:"Fog. Rocks."},
  ]);
  assert.deepEqual(draft.row, {
    ...row, revision:0, day:2, rules:[], knowledge:{knows:"",suspects:"",misbeliefs:"",conceals:"",unknown:""},
  });
  assert.ok(checkContent(draft.row));
  assert.ok(checkContent({...draft.row, rules:row.rules}));
});

test("Shifted profiles give a correction message and no cues", () => {
  const invalid = {...profile, confirmed:{
    writing:"Under stress he pauses.", samples:"When writing, keep it short.", pressure:"“Enough!”",
  }};
  const draft = firstDraft("film","a",1,[invalid],[]);
  assert.ok(draft?.issue);
  assert.deepEqual(draft.cues, []);
});
