import test from "node:test";
import assert from "node:assert/strict";
import { preflight, storyTime, type Moment } from "../../lib/rehearsal/story-time";
import { calendar, checkCalendar, context, questions } from "../../lib/rehearsal/post-crash";

const c = { cost:.41, audience:.5, airtime:.48, urgent:false, peer:false, qa:true };
const scope = context(c);
const ref = (id:string) => ({...scope,id});
const scene = (id:string,beat:number):Moment => ({...ref(id),day:9,beat,needs:[]});
const small = ["observe","receive","brief","air"].map(scene);
const start = () => storyTime<"A"|"B">(scope,small,{A:ref("observe"),B:ref("receive")},
  ["first","second"],["one","two"]);

test("v12 cannot feed the post-crash logs into the earlier R-17 release",()=>{
  const plan = calendar(c);
  plan[0].needs.push(ref("logs"));
  assert.throws(()=>checkCalendar(c,plan),/future cause: logs -> release-R17/);
  const shifted = calendar(c);
  shifted.at(-1)!.day += 1;
  assert.throws(()=>checkCalendar(c,shifted),/anchors/);
  const edited = calendar(c);
  edited.find(m=>m.id==="logs")!.needs = [];
  assert.throws(()=>checkCalendar(c,edited),/prerequisites/);
});

test("cross-history, missing and simultaneous causes fail before any move",()=>{
  for (const bad of [{...ref("observe"),branch:"alternative"},{...ref("observe"),project:"another"}])
    assert.throws(()=>preflight(scope,[small[0],{...small[1],needs:[bad]}]),/Different story/);
  assert.throws(()=>preflight(scope,[{...small[0],needs:[ref("missing")]}]),/future cause/);
  assert.throws(()=>preflight(scope,[small[0],scene("also",0)]),/Unordered/);
  assert.throws(()=>preflight(scope,[small[0],scene("observe",2)]),/Invalid story/);
  assert.throws(()=>storyTime<"a">(scope,small,{a:{...ref("receive"),branch:"other"}},
    ["a"],["b"]),/Unknown fact/);
});

test("a future observation cannot alter an earlier same-day choice, even through a stale view",()=>{
  function prefix(observeLater:boolean) {
    const book = start(), early = book.enter("observe");
    assert.throws(()=>early.witness("first",["B"]),/fact time/);
    early.witness("first",["A"]);
    const choice = early.knows("first").includes("B") ? "later" : "now";
    const later = book.enter("receive");
    if (observeLater) later.witness("first",["B"]);
    assert.throws(()=>early.knows("first"),/Expired/);
    assert.throws(()=>book.enter("observe"),/Skipped/);
    return {choice,known:later.knows("first")};
  }
  assert.deepEqual(prefix(false),{choice:"now",known:["A"]});
  assert.deepEqual(prefix(true),{choice:"now",known:["A","B"]});
});

test("a private fact requires receipt, two approvals and the precise speaker and outlet",()=>{
  const log = start();
  const seen = log.enter("observe");
  seen.witness("first",["A"]);
  const delivery = log.enter("receive");
  assert.deepEqual(delivery.knows("second"),[]);
  assert.throws(()=>delivery.deliver("second","first",["A"]),/lacks fact/);
  assert.throws(()=>delivery.deliver("first","outsider",["A"]),/boundary/);
  const grant = {authority:"one",speaker:"second",channel:"brief",facts:["A" as const]};
  assert.throws(()=>delivery.authorize(grant),/Invalid clearance/);
  delivery.deliver("first","second",["A"]);
  delivery.authorize(grant);
  for (const authority of ["one","two"]) delivery.authorize({...grant,authority,channel:"air"});
  const b = log.enter("brief");
  assert.throws(()=>b.publish("second",["outside"],["A"]),/Uncleared/);
  const live = log.enter("air");
  assert.throws(()=>live.publish("first",["outside"],["A"]),/Uncleared/);
  assert.deepEqual(live.knows("outside"),[]);
  live.publish("second",["outside"],["A"]);
  assert.deepEqual(live.knows("outside"),["A"]);
  assert.equal(log.audit().entries.at(-1)?.at.id,"air");
});

test("an independent journalist can ask either question or pass, without seeing the answer",()=>{
  assert.equal(questions(["result","reach"],"news",c,null).chosen,"sample");
  assert.equal(questions(["result"],"news",c,null).chosen,"reach");
  assert.equal(questions(["result","reach"],"news",{...c,airtime:1},null).chosen,null);
  assert.equal(questions(["result","reach","sample"],"peer",c,null).chosen,null);
  assert.equal(questions([],"news",c,"sample").chosen,null);
});
