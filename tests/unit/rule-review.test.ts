import assert from "node:assert/strict";
import test from "node:test";
import {
  checkContent, chooseMove, firstDraft, knowledgeText, moveLabels, reviewConcerns, reviewState,
  type ConcernEntry, type Moves, type RuleVersion,
} from "../../lib/characters/rule-review";

const row: RuleVersion = {
  project_id: "film", character_id: "a", revision: 2, profile_version: 3, day: 1, status: "draft", moves: {},
  rules: ["Checks the log.", "Calls the crew.", "Revisits the route.", "Stays ashore.", "Asks for proof."],
  knowledge: {knows:"The ship sailed.", suspects:"Fog.", misbeliefs:"", conceals:"", unknown:"Where it went."},
};

test("All five fields can remain unknown, including knowledge and intentional concealment.", () => {
  assert.equal(checkContent(row), null);
  const knowledge = { knows: "", suspects: "", misbeliefs: "", conceals: "", unknown: "" };
  assert.equal(checkContent({ ...row, knowledge }), null);
  for (const value of ["", "  ", "\t"]) assert.equal(knowledgeText(value), "Unknown");
  assert.equal(knowledgeText("  It sailed. "), "It sailed.");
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
    assert.equal(reviewState(version,3,1,[]),status);
    assert.equal(reviewState(version,4,1,[]),"outdated");
    assert.equal(reviewState(version,3,2,[]),"outdated");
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
  assert.equal(checkContent({...draft.row, rules:row.rules}),null);
});

test("Shifted profiles give a correction message and no cues", () => {
  const invalid = {...profile, confirmed:{
    writing:"Under stress he pauses.", samples:"When writing, keep it short.", pressure:"“Enough!”",
  }};
  const draft = firstDraft("film","a",1,[invalid],[]);
  assert.ok(draft?.issue);
  assert.deepEqual(draft.cues, []);
});

const root = "338efb64-cec1-4b69-9c48-d11e4832a618";
const open: ConcernEntry = {
  id: root, root_id: root, project_id: "film", character_id: "a", day: 1, seq: 1, action: "open",
  title: "Check with Sam", kind: "Aspiration", settle_when: "The log agrees.", intensity: 50, fade: 10,
  use_in_room: false, withdrawn_at: null,
};
const choice = { id: root, title: "Check with Sam", condition: "The log agrees." };

test("Review exposes only the selected person's active concerns on the selected day", () => {
  const closed = { ...open, id: "event2", seq: 2, day: 2, action: "resolve" as const };
  const others = [
    { ...closed, project_id: "other-film" },
    { ...closed, character_id: "b" },
    { ...open, character_id: "b", id: "secret", root_id: "secret", title: "Secret" },
    { ...open, id: "faded", root_id: "faded", intensity: 10 },
    { ...open, id: "hidden", root_id: "hidden", withdrawn_at: "yesterday" },
    { ...open, id: "later", root_id: "later", day: 3 },
  ];
  assert.deepEqual(reviewConcerns("film","a",2,[...others,open]), [choice]);
  assert.deepEqual(reviewConcerns("film","a",2,[open,closed]), []);
  assert.deepEqual(reviewConcerns("film","a",2,[open,{...closed,withdrawn_at:"today"}]), [choice]);
  assert.deepEqual(reviewConcerns("film","a",3,[open,closed,{...closed,day:3,seq:3,id:"event3",action:"reopen"}]), [choice]);
});

test("Only six known moves are accepted for valid concern IDs. Auto removes the override.", () => {
  for (const tactic of Object.keys(moveLabels) as Moves[string][]) {
    const moves = chooseMove({}, root, tactic);
    assert.equal(checkContent({ ...row, moves }), null);
    assert.deepEqual(chooseMove(moves, root, "auto"), {});
    assert.equal(moves[root], tactic);
  }
  const large = Object.fromEntries(Array.from({length: 51}, (_,i) => [root.slice(0,-3)+String(i).padStart(3,"0"),"plan"]));
  for (const moves of [null, false, [], large, {unscoped:"verify"}, {[root.toUpperCase()]:"probe"},
    {[root]:"auto"}, {[root]:"constructor"}, {[root]:["verify"]}, {[root]:null}, {[root]:"private text"}]) {
    assert.ok(checkContent({ ...row, moves: moves as Moves }));
  }
});

test("A closed concern blocks both a current draft and a previously approved copy until a new draft", () => {
  for (const status of ["draft","approved"] as const) {
    const version = { ...row, status, moves: { [root]:"probe" as const } };
    assert.equal(reviewState(version,3,1,[choice]),status);
    assert.equal(reviewState(version,3,1,[]),"outdated");
    assert.equal(reviewState(version,3,1,[{...choice,id:"different"}]),"outdated");
  }
});
