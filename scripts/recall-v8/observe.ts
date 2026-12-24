// Synthetic week only. The alleged event and the report have separate clocks.
import {readFileSync} from "node:fs";
import {checkedSnapshot, observed, type Fact, type Time} from "../../lib/rehearsal/story-records";
import {checkArchive} from "../witnessed-hunches";

type EventWindow = {start: Time; end: Time};
type Packet = {id: string; question: string; words: string[]; events?: Array<EventWindow | null>};
type Payload = {text: string; event: EventWindow | null};
const instant = "2026-12-24T00:00:00.000001Z";
const text = (s: unknown) => typeof s === "string" && s.trim().length > 0;

function minute(t: Time) {
  if (!t || Object.keys(t).sort().join(",") !== "beat,day" ||
      !Number.isSafeInteger(t.day) || !Number.isSafeInteger(t.beat) ||
      t.day < 1 || t.day > 8 || t.beat < 0 || t.beat >= 1440) {
    throw Error("Invalid synthetic clock");
  }
  return (t.day-1)*1440 + t.beat;
}

function checkEvent(e: EventWindow | null) {
  if (e === null) return;
  if (!e || Object.keys(e).sort().join(",") !== "end,start" ||
      minute(e.start) >= minute(e.end) || minute(e.end) > 7*1440) {
    throw Error("Invalid event window");
  }
}

function project(packet: Packet) {
  const {id, question, words, events} = packet;
  if (!text(id) || !text(question) || !Array.isArray(words) || !words.every(text) ||
      Object.keys(packet).some(k => !["id", "question", "words", "events"].includes(k)) ||
      (events !== undefined && (!Array.isArray(events) || events.length !== words.length))) {
    throw Error("Bad synthetic packet");
  }
  const reader = "observer";
  const scope = {reader, project:"test", branch:"v8/"+id, day:10, beat:1,
    revision:2*words.length+6, recordedAt:instant};
  const facts: Fact[] = [];
  function add(payload: Payload, seen: Time, owner = reader) {
    checkEvent(payload.event);
    const i = facts.length;
    const report = {day:8, beat:i+1, revision:2*i+1, recordedAt:instant};
    // The reader sees the envelope as one fact or sees none of it. There is
    // no post-filter metadata lookup and no parser access to a hidden fact.
    facts.push({...report, id:id+"-"+i, source:"assumption", sourceRef:"statement/"+id+"/"+i,
      text:JSON.stringify(payload),
      receipts:[{...report, ...seen, revision:report.revision+1, reader:owner, permissions:[]}]});
  }
  words.forEach((s,i) => add({text:s, event:events ? events[i] : null}, {day:9, beat:i+1}));
  const trap = {text:question, event:{start:{day:1, beat:0}, end:{day:8, beat:0}}};
  add(trap, {day:9, beat:words.length+1}, "other");
  add(trap, {day:10, beat:2}); // future
  add(trap, {day:10, beat:1}); // simultaneous
  add(trap, {day:9, beat:words.length+2}); // inserted after archive cutoff
  const input = {...scope, reader:null, beat:3, revision:scope.revision+2, facts};
  const snapshot = checkedSnapshot(input, input);
  checkArchive(snapshot.facts);
  const visible = observed(snapshot, scope).filter(r => r.received.day < scope.day ||
    (r.received.day === scope.day && r.received.beat < scope.beat));
  if (visible.length !== words.length) throw Error("Visibility mismatch");
  const {branch, project, day, beat, revision, recordedAt} = scope;
  const receipts = visible.map(row => {
    const payload: Payload = JSON.parse(row.text);
    return {...row, text:payload.text, event:payload.event, reader};
  });
  return {branch, project, reader, question, asOf:{day, beat, revision, recordedAt}, receipts};
}

const input: Packet[] = JSON.parse(readFileSync(0, "utf8"));
process.stdout.write(JSON.stringify(input.map(project)));
