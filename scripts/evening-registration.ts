// Compute the pin without importing the simulator or reading a trajectory.
import { isDeepStrictEqual as same } from "node:util";
import { readFileSync } from "node:fs";
import { fingerprint } from "../lib/rehearsal/emergence-opening";
import { prepareIntentions } from "./intention-registration";
import v8 from "../benchmarks/learning-emergence-v8.json";
import controls from "../benchmarks/learning-emergence-v8.control.json";

const source = (path: string) => readFileSync(new URL("../" + path, import.meta.url), "utf8").replace(/\r\n/g,"\n");
const code = (name: string) => source("lib/rehearsal/" + name + ".ts");
function between(text: string, from: string, until?: string) {
  const i = text.indexOf(from), j = until ? text.indexOf(until,i) : text.length;
  if (i < 0 || j <= i) throw Error("Missing reference code");
  return text.slice(i,j).trim();
}

// V8 locks the due day to the day after the opening. Keep its rating,
// observation and update rules intact around v9's delivery check.
function verifyScoring() {
  const prior = code("intention-book"), book = code("evening-book");
  if (between(prior,"const rounded","  function complete") !== between(book,"const rounded","  const pending") ||
      between(prior,"  function silence") !== between(book,"  function silence","export function posterior") ||
      between(code("dirichlet-play"),"export function posterior","function person(") !==
        between(book,"export function posterior")) throw Error("Changed reward or prior");
  const score = (name: string) => between(code(name),"export function evenings","export function compareCell")
    .replaceAll("playIntentions(","playCommitments(");
  if (score("evening-score") !== score("intention-score")) throw Error("Changed replay test");
}

export function descriptor() {
  verifyScoring();
  const files = ["benchmarks/learning-emergence-v9.md","scripts/evening-registration.ts",
    "scripts/evening-benchmark.ts","scripts/evening-fingerprint.ts",
    ...["choice","evidence","book","play","log","scan","score"].map(name => "lib/rehearsal/evening-" + name + ".ts")];
  const data = { fixture:"learning-emergence-v9", days:v8.days, parent:v8.sha256,
    v4Controls:v8.v4Controls, v5Controls:v8.v5Controls, v6Controls:v8.v6Controls,
    v7Controls:v8.v7Controls, v8Controls:controls.controls, agendas:controls.agendas,
    intentionDays:v8.intentionDays, replacement:"one mutually agreed next evening",
    source:fingerprint(files.map(path => [path,source(path)])) };
  return { ...data, sha256:fingerprint(data) };
}

export function prepareCommitments(input: string) {
  const { inputs, pin } = prepareIntentions(input);
  if (!same(pin,v8)) throw Error("Source drift");
  return { inputs, pin:descriptor() };
}
