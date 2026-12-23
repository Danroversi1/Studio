// Registration only. Do not load the simulator, draw a case or read a v11 trace.
import { readFileSync } from "node:fs";
import { isDeepStrictEqual as same } from "node:util";
import { fingerprint } from "../lib/rehearsal/emergence-opening";
import { prepareCancellations } from "./cancellation-registration";
import v10 from "../benchmarks/learning-emergence-v10.json";
import control from "../benchmarks/learning-emergence-v10.control.json";

const source = (path:string) => readFileSync(new URL("../"+path,import.meta.url),"utf8").replace(/\r\n/g,"\n");
const code = (name:string) => source("lib/rehearsal/"+name+".ts");
function tail(name:string, token:string) {
  const text = code(name), start = text.indexOf(token);
  if (start < 0) throw Error("Missing registered source");
  return text.slice(start);
}

function verify() {
  const channel = (name:string) => tail(name,"function draw(").split("\n}")[0];
  if (channel("resolution-lab") !== channel("retests") ||
      !["resolution-lab","retests"].every(name => code(name).includes('const version = "blind-retest-v1";')))
    throw Error("Lab draw drift");
  const proof = tail("resolution-proof","function prior(").replaceAll("playResolution(","playCancellations(");
  if (proof !== tail("cancellation-log","function prior(")) throw Error("Diagnostic drift");
  const score = tail("resolution-score","const epsilon").replaceAll("playResolution(","playCancellations(")
    .replace("scoreResolution(","scoreCancellations(").replace(" replay:replayReport(w,on),","")
    .replace("[r.w, r.agenda]","[r.w.steps, r.w.openings, r.agenda]").replace(" condition:summary.condition,","");
  if (score !== tail("cancellation-score","const epsilon")) throw Error("Scoring drift");
}

export function descriptor() {
  verify();
  const files = ["benchmarks/learning-emergence-v11.md","scripts/resolution-registration.ts",
    "scripts/resolution-benchmark.ts","scripts/resolution-fingerprint.ts",
    ...["lab","world","play","proof","scan","score","replay"].map(n => "lib/rehearsal/resolution-"+n+".ts"),
    ...["retests","retest-schedule","engine","intentions","exchange","aftermath"].map(n => "lib/rehearsal/"+n+".ts")];
  const data = { fixture:"learning-emergence-v11", days:v10.days, parent:v10.sha256,
    v4Controls:v10.v4Controls, v5Controls:v10.v5Controls, v6Controls:v10.v6Controls, v7Controls:v10.v7Controls,
    v8Controls:v10.v8Controls, v9Controls:v10.v9Controls, v10Controls:control.controls, agendas:control.agendas,
    conditions:["seeded","conclusive","inconclusive","no-reply"], primary:"seeded",
    source:fingerprint(files.map(path => [path,source(path)])) };
  return { ...data, sha256:fingerprint(data) };
}

export function prepareResolution(input:string) {
  const { inputs,pin } = prepareCancellations(input);
  if (!same(pin,v10)) throw Error("Prior source drift");
  return { inputs,pin:descriptor() };
}
