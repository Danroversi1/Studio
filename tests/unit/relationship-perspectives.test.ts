import { strict as assert } from "node:assert";
import test from "node:test";
import { enact } from "../../lib/rehearsal/aftermath";
import { rehearseDay, type DailyResult } from "../../lib/rehearsal/daily";
import { changedPerspectives, relationshipPolicy, type FrameRow } from "../../lib/rehearsal/frames";
import { morningPath } from "../../lib/rehearsal/morning";
import { relationshipCards, watchTimeline } from "../../lib/rehearsal/watch";
import { findings } from "../../lib/rehearsal/writer-packet";
import type { Actor, Run, Seed } from "../../lib/rehearsal/types";

function person(id: string, title: string, stress = 0): Actor {
  return {
    id, name: id, role: "supporting", stress, restStress: 0, happiness: 0, restHappiness: 0, rate: 15,
    threshold: 60, scored: false, views: [],
    concerns: [{ id: id + "-aim", title, test: "", intensity: 70, fade: 0, kind: "Aspiration" }],
  };
}

function approvals(): FrameRow[] {
  const base = { project_id: "film", revision: 2, hub_id: "Lou", hub_revision: 3, other_revision: 2 };
  return [
    { ...base, kind: "home", other_id: "Ali", concern_id: "Ali-aim", policy: {
      hub: { rule: 3, behavior: "defer", knowledge: "conceals", outlook: "open" },
      other: { rule: 2, behavior: "ask", knowledge: "unknown", outlook: "guarded" },
    } },
    { ...base, kind: "research", other_id: "Zed", concern_id: "Zed-aim", policy: {
      hub: { rule: 1, behavior: "recheck", knowledge: "conceals", outlook: "open" },
      other: { rule: 4, behavior: "share", knowledge: "knows", outlook: "open" },
    } },
  ];
}

function setup(day = 1, rows = approvals()): Seed {
  // Deliberately reverse time in cast, database and alphabetical order.
  const actors = [person("Ali","A weekend with Lou together",54), person("Zed","Ask Lou for advice"),
    person("Lou","Check the evidence")];
  return { actors, day, today: "2026-01-0" + day, anchor: "2026-01-01", exposures: [], regions: [],
    intentPolicy: { version: 1, moves: [] }, relationships: relationshipPolicy("film", actors, rows) };
}
function next(seed: Seed, parent: DailyResult | null = null) {
  return rehearseDay({ project: "film", generation: "new", id: "day" + seed.day, parent_id: parent?.id ?? null,
    run_date: seed.today, day: seed.day, opening: 1, beat_version: 0 }, seed, {version: 0, beats: []}, parent);
}
const pair = (run: Run, day: number, kind: "home" | "research") =>
  run.scenes.find(s => s.day === day && s.perspective?.kind === kind)!.perspective!;
const path = (s: Seed) => enact(s).path;

test("The same morning changes only the central person's attention and alters an otherwise identical evening", () => {
  const seed = setup(), original = structuredClone(seed);
  const story = path(seed), separate = path({ ...seed, withoutCarry: true });
  assert.deepEqual(seed, original);
  assert.deepEqual(story.scenes.filter(s => s.day === 1).map(s => s.perspective?.kind), ["research","home"]);
  assert.deepEqual(pair(story,1,"research"),pair(separate,1,"research"));
  assert.match(pair(story,1,"research").sides[0].action,/mistake .*whether to publish/);
  assert.equal(story.steps.find(s => s.actor === "Lou")?.afterMeeting,"distracted");
  assert.ok(story.steps.filter(s => s.actor !== "Lou").every(s => !s.afterMeeting));
  assert.match(pair(story,1,"home").sides[1].action,/decide later/);
  assert.match(pair(separate,1,"home").sides[1].action,/offered a specific time/);
  assert.deepEqual(story.steps.filter(s => s.day === 1),separate.steps.filter(s => s.day === 1));
  // Without a morning at all the same partner makes the same offer as in the isolated condition.
  assert.deepEqual(pair(path(setup(1,[approvals()[0]])),1,"home"),pair(separate,1,"home"));
  const old = path({ ...seed, relationships: undefined });
  assert.ok(old.scenes.some(s => s.day === 1 && [s.left,s.right].includes("Ali")));
  assert.ok(old.scenes.every(s => !s.perspective));
  assert.doesNotMatch(JSON.stringify(old),/lost the thread/);
});

test("The evening partner never sees the morning, its private director event or the researcher's belief", () => {
  const seed = setup();
  seed.directorBeats = [{id:"private",day:1,origin:"director",basis:"fiction",text:"PRIVATE_METHOD",
    actors:["Zed"],intensity:1}];
  const story = path(seed);
  const evening = pair(story,1,"home").sides[0];
  const observer = watchTimeline(seed, story, story).flatMap(d => d.rows.filter(r => r.actor === "Ali"));
  assert.doesNotMatch(JSON.stringify([evening,observer,story.steps.filter(s=>s.actor==="Ali")]),
    /Zed|PRIVATE_METHOD|research|mistake|earlier question|publish|test the claim/i);
  assert.match(evening.after,/chose work/);
  const alternative = approvals();
  alternative[1].policy.other.knowledge = "conceals";
  const guarded = path(setup(1,alternative));
  assert.doesNotMatch(pair(guarded,1,"research").sides[0].action,/mistake|publish/);
  assert.deepEqual(pair(guarded,1,"home").sides[0],evening);
});

test("A stressful evening causes a mistaken attribution, then a visible offer changes it. Quiet days add no cards", () => {
  const seed = setup(), first = next(seed);
  const prior = pair(first.run,1,"home").sides[0];
  assert.match(prior.after,/chose work/);
  assert.match(prior.why,/pressure/i);
  const calm = setup();
  calm.actors[0].stress = 0;
  assert.match(pair(path(calm),1,"home").sides[0].after,/wonder/);
  const second = next(setup(2),JSON.parse(JSON.stringify(first)));
  assert.deepEqual(second.run.scenes.filter(s=>s.day===1),first.run.scenes);
  assert.equal(second.summary.note,undefined);
  const revised = pair(second.run,2,"home").sides[0];
  assert.equal(revised.before,prior.after);
  assert.match(revised.after,/misread/);
  assert.match(pair(second.run,2,"home").sides[1].action,/marked off/);
  assert.match(second.summary.carried.join(" "),/chose work/);
  assert.match(second.summary.learned.join(" "),/misread/);
  const third = next(setup(3),second);
  assert.equal(changedPerspectives(third.run,3).length,0);
  assert.equal(relationshipCards(third.run,3,new Set(seed.actors.map(a => a.id))).length,0);
  assert.equal(third.run.scenes.filter(s => s.day === 3).length,0);
  assert.equal(first.summary.morning?.question,first.run.scenes.find(s => s.perspective?.kind==="home")?.question);
});

test("A second visible delay can reinforce a mistaken reading", () => {
  const seed = setup();
  seed.actors[2].stress = 85;
  seed.actors[2].rate = 0;
  const story = path(seed);
  const partner = pair(story,2,"home").sides[0];
  assert.equal(partner.before,pair(story,1,"home").sides[0].after);
  assert.match(partner.why,/another delay/);
  assert.match(partner.action,/blocked out/);
  assert.equal(story.scenes.filter(s => s.perspective?.kind==="home").length,2);
});

test("An independent decision has to be voiced, and closes the outstanding offer", () => {
  const rows = approvals();
  rows[0].policy.other.behavior = "pursue";
  rows[0].policy.other.knowledge = "knows";
  const seed = setup(1, rows);
  const story = path(seed);
  assert.match(pair(story,1,"home").sides[0].action,/told Lou.*accept the offer/);
  assert.match(pair(story,1,"home").sides[1].after,/can’t assume/);
  assert.equal(story.scenes.filter(s => s.perspective?.kind==="home").length,1);
});

test("A linked goal must win first. Its wording, category, bystanders and an old press choice cannot give authority", () => {
  const seed = setup(), expected = path(seed).scenes.filter(s=>s.perspective);
  const peer = seed.actors[1];
  peer.concerns[0].title = "Demand a decision on our future together with Ali";
  peer.concerns[0].kind = "Fear";
  peer.concerns[0].test = "Meet an arbitrary deadline";
  seed.intentPolicy!.moves.push({actor:"Zed",concern:"Zed-aim",tactic:"press"});
  peer.views.push({partner:"Ali",trust:80});
  seed.actors.reverse();
  const result = path(seed);
  assert.deepEqual(result.scenes.filter(s=>s.perspective),expected);
  assert.ok(!result.scenes.some(s => [s.left,s.right].includes("Zed") && [s.left,s.right].includes("Ali")));
  assert.equal(result.steps.find(s=>s.actor==="Zed")?.goal?.tactic,"probe");
  peer.concerns.push({...peer.concerns[0],id:"alternative",title:"A different aim",intensity:99,fade:0});
  assert.ok(path(seed).scenes.every(s => s.perspective?.kind!=="research"));
  peer.concerns.pop();
  seed.intentPolicy!.moves[0].tactic="pause";
  assert.ok(path(seed).scenes.every(s => s.perspective?.kind!=="research"));
});

test("Knowledge, behavior, threshold and concern expiry constrain both first moves and returns", () => {
  const rows=approvals();
  rows[1].policy.other.knowledge="unknown";
  const seed=setup(1,rows);
  seed.actors[1].concerns[0].fade=70;
  const story=path(seed);
  assert.doesNotMatch(pair(story,1,"research").sides[0].action,/mistake|publish/);
  assert.equal(story.scenes.filter(s=>s.perspective?.kind==="research").length,1);
  rows[1].policy.hub.behavior="explain";
  const clear=path(setup(1,rows));
  assert.equal(clear.steps.find(s => s.actor === "Lou")?.afterMeeting,"present");
  assert.match(pair(clear,1,"research").sides[1].action,/walked through/);
  const blocked=setup();
  blocked.actors[1].stress=80;
  assert.ok(!path(blocked).scenes.some(s => s.perspective?.kind==="research" && s.day===1));
});

test("Only the approved projection is retained. Invalid, duplicate or foreign frames cannot add people or facts", () => {
  const seed=setup(), rows=approvals();
  const extra={...rows[0],facts:{standing:"PRIVATE_FACT"},policy:{...rows[0].policy,
    hub:{...rows[0].policy.hub,raw:"PRIVATE_RULE"}}};
  assert.doesNotMatch(JSON.stringify(relationshipPolicy("film",seed.actors,[extra])),/PRIVATE/);
  assert.equal(relationshipPolicy("different",seed.actors,rows),undefined);
  assert.equal(relationshipPolicy("film",seed.actors,[{...rows[0],concern_id:"Zed-aim"}]),undefined);
  assert.throws(()=>relationshipPolicy("film",seed.actors,[...rows,rows[0]]));
  assert.throws(()=>relationshipPolicy("film",seed.actors,[{...rows[0],hub_id:"Ali"}]));
  rows[0].policy.hub.behavior="share";
  assert.throws(()=>relationshipPolicy("film",seed.actors,rows));
});

test("New approvals leave a legacy parent intact. A revised active pair retires earlier readings with a notice", () => {
  const legacy=setup();
  delete legacy.relationships;
  delete legacy.intentPolicy;
  const previous=next(legacy), continuation=next(setup(2), previous);
  assert.equal(continuation.seed.relationships,undefined);
  assert.equal(continuation.summary.note,undefined);
  assert.deepEqual(continuation.run.scenes.filter(s=>s.day===1),previous.run.scenes);
  const fresh=next(setup());
  assert.deepEqual(fresh.summary.carried,[]);
  const edited=setup(2);
  edited.relationships!.frames[0].revision++;
  const restarted=next(edited,fresh);
  assert.match(restarted.summary.note!,/relationships changed/);
  assert.deepEqual(restarted.summary.carried,[]);
  assert.equal(restarted.seed.day,2);
});

test("The writer gets the selected encounter and attributed readings without borrowing the other thread", () => {
  const seed=setup();
  seed.directorBeats=[{id:"private",day:1,origin:"director",basis:"fiction",text:"PRIVATE_METHOD",
    actors:["Zed"],intensity:1,links:[{actor:"Zed",concern:"Zed-aim",reading:"opportunity",detail:"PRIVATE_LINK"}]}];
  const run=path(seed);
  const chosen=morningPath(seed,run,1)!;
  const text=findings({seed,run,backfill:false,learning:true,sources:"both",plans:[]},chosen);
  assert.match(text,/chose work/);
  assert.match(text,/lost the thread/);
  assert.doesNotMatch(text,/Zed|PRIVATE_METHOD|PRIVATE_LINK|whether to publish|described a mistake/);
});

test("A private beat without a change in strain cannot stage both conversations again", () => {
  const seed=setup();
  const control=path(seed);
  seed.directorBeats=[{id:"private",day:3,origin:"director",basis:"fiction",text:"PRIVATE",
    actors:["Lou"],intensity:1,links:[{actor:"Lou",concern:"Lou-aim",reading:"opportunity"}]}];
  const updated=path(seed);
  assert.deepEqual(updated.scenes,control.scenes);
  assert.equal(updated.steps.find(s=>s.day===3 && s.actor==="Lou")?.directorBeats?.length,1);
});

test("Private knowledge may change what the hub admits, but the listener only hears the admission", () => {
  const rows=approvals();
  rows[0].policy.hub.knowledge="knows";
  const evening=pair(path(setup(1,rows)),1,"home");
  assert.match(evening.sides[1].action,/admitted feeling preoccupied/);
  assert.match(evening.sides[0].after,/let me down gently/);
  assert.doesNotMatch(JSON.stringify(evening.sides[0]),/Zed|publish|mistake/);
});

test("A generous admission can preoccupy someone even when their outward scientific advice stays the same", () => {
  const rows = approvals();
  rows[1].policy.hub.behavior = "explain";
  const candid = path(setup(1,rows));
  rows[1].policy.other.behavior = "challenge";
  const method = path(setup(1,rows));
  assert.equal(pair(candid,1,"research").sides[1].action,pair(method,1,"research").sides[1].action);
  assert.equal(candid.steps.find(s=>s.actor==="Lou")?.afterMeeting,"distracted");
  assert.equal(method.steps.find(s=>s.actor==="Lou")?.afterMeeting,"present");
  assert.notEqual(pair(candid,1,"home").sides[1].action,pair(method,1,"home").sides[1].action);
});

test("A return to an undisclosed result cannot reveal it. Only the speaking partner can invite another meeting", () => {
  const rows = approvals();
  rows[1].policy.other.knowledge = "unknown";
  const seed = setup(1,rows);
  seed.directorBeats=[{id:"invite",day:4,origin:"director",basis:"fiction",text:"A reason to ask again",
    actors:["Zed"],intensity:1,links:[{actor:"Zed",concern:"Zed-aim",reading:"opportunity"}]}];
  const story=path(seed);
  assert.match(pair(story,2,"research").sides[1].action,/question they had left open/);
  assert.doesNotMatch(JSON.stringify(pair(story,2,"research")),/disputed result|mistake|publish/);
  assert.deepEqual(story.scenes.filter(s=>s.day===4).map(s=>s.perspective?.kind),["research"]);
});
