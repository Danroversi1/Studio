import {test} from "node:test";
import assert from "node:assert/strict";
import {resolver} from "./registry";
import {producer, cut, demo} from "./source";

const read=resolver(demo);
test("longest cast mention, exact object, no silent expansion",()=>{
  assert.deepEqual(read("Lex Grey inspected the silver pocket watch on Tuesday."),{
    actor:"02",object:"W",actorSpan:"lex grey",objectSpan:"silver pocket watch",room:false,
    masked:"Zelia inspected the pump on Tuesday."});
  assert.equal(read("Lex Ortiz was in Room 22 at 22:00 on Monday.").object,"X");
  assert.equal(read("Lex Ortiz checked the timepiece on Monday.").object,"W");
  assert.equal(read("Lex Ortiz checked the silver on Monday.").unresolved,"registry/unknown object");
  assert.equal(read("Lex Ortiz checked the timepiece case on Monday.").unresolved,"registry/object boundary");
  assert.equal(read("Lex Ortiz examined the red timepiece on Monday.").unresolved,"registry/object boundary");
  assert.equal(read("Lex Ortiz checked the timepiece and silver ring.").unresolved,"registry/ambiguous object");
});
test("namesake, duplicate alias, second person and unregistered last name",()=>{
  for(const who of ["Lex","Lex Ortiz and Lex Grey","Lex Grey Ford","Lex Adams"])
    assert.ok(read(who+" inspected the silver ring.").unresolved);
  const also=resolver({...demo,actors:[{id:"S",name:"Lex",aliases:[]},...demo.actors]});
  assert.equal(also("Lex Grey inspected the silver ring.").actor,"02");
  const names=resolver({...demo,actors:[{id:"S",name:"Sam",aliases:["May"]}]});
  assert.ok(names("Sam Adams inspected the silver ring.").unresolved);
  assert.ok(names("May inspected the silver ring.").unresolved);
  assert.ok(names("Sam was there at 22:00.").unresolved);
});
test("source envelope appears only after receipt, survives same-name aliases and registry changes",()=>{
  const reg=structuredClone(demo);
  const store=producer("lab","demo","narrator",reg);
  reg.actors.splice(0,1);
  const write=()=>store.write({id:"E",actorId:"01",operation:"inspect",objectId:"R",
    asserted:true,window:[2,0,3,0]},"She did.");
  write();
  assert.throws(write,/duplicate/);
  assert.deepEqual(store.read({...cut,day:9,beat:1}),[]);
  assert.deepEqual(store.read({...cut,revision:999}),[]);
  assert.deepEqual(store.read({...cut,reader:"outsider"}),[]);
  assert.throws(()=>store.read({...cut,branch:"other"}));
  assert.throws(()=>store.read({...cut,project:"other"}));
  const value=store.read({...cut,day:9,beat:2})[0].value;
  assert.ok("actor" in value);
  assert.equal(value.actor,"01");
  value.interval[0]=8;
  assert.deepEqual(store.read(cut)[0].value,{actor:"01",action:"inspect",object:"R",
    interval:[2,0,3,0],polarity:"positive",source:'["lab","demo","E"]'});
});
test("malformed typed records cannot re-enter as valid prose",()=>{
  const store=producer("lab","demo","narrator",demo);
  store.write({id:"Q",actorId:"01",operation:"inspect",objectId:"W",
    asserted:true,window:[1,0,1,0]},"Lex Ortiz inspected the silver pocket watch on Monday.");
  assert.deepEqual(store.read(cut)[0].value,{unresolved:"source/invalid clock"});
});
