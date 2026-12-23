// Compute the pin without importing the simulator or reading a trajectory.
import { isDeepStrictEqual as same } from "node:util";
import { readFileSync } from "node:fs";
import { fingerprint } from "../lib/rehearsal/emergence-opening";
import { prepareCommitments } from "./evening-registration";
import v9 from "../benchmarks/learning-emergence-v9.json";
import controls from "../benchmarks/learning-emergence-v9.control.json";

const source = (path: string) => readFileSync(new URL("../" + path, import.meta.url), "utf8").replace(/\r\n/g,"\n");
const code = (name: string) => source("lib/rehearsal/" + name + ".ts");
function between(text: string, from: string, until?: string) {
  const i = text.indexOf(from), j = until ? text.indexOf(until,i) : text.length;
  if (i < 0 || j <= i) throw Error("Missing reference code");
  return text.slice(i,j).trim();
}

// The same ratings, budget, prior and gate. V10 routes one kind of credit
// exclusively to the commitment decision. It cannot prove a route flip.
function verifyScoring() {
  const book = code("cancellation-book"), prior = code("evening-book");
  const ratings = (text:string) => between(text,"const rounded","return { progress, confidence, reason: outcome };");
  const charge = (text:string) => between(text,"const spent", "rounded(spent));");
  if (ratings(book) !== ratings(prior) || charge(book) !== charge(prior)) throw Error("Changed credit");
  const score = (version:string) => between(code(version+"-score"),"const epsilon")
    .replaceAll("playCancellations(","playCommitments(").replace("scoreCancellations(","scoreCommitments(")
    .replace('u.target !== "route" || ',"").replace(" protection:provenProtection(w,on),","");
  if (score("evening") !== score("cancellation")) throw Error("Changed replay test");
}

export function descriptor() {
  verifyScoring();
  const files = ["benchmarks/learning-emergence-v10.md","scripts/cancellation-registration.ts",
    "scripts/cancellation-benchmark.ts","scripts/cancellation-fingerprint.ts",
    ...["choice","book","play","log","scan","score"].map(name => "lib/rehearsal/cancellation-" + name + ".ts")];
  const data = { fixture:"learning-emergence-v10", days:v9.days, parent:v9.sha256,
    v4Controls:v9.v4Controls, v5Controls:v9.v5Controls, v6Controls:v9.v6Controls,
    v7Controls:v9.v7Controls, v8Controls:v9.v8Controls, v9Controls:controls.controls, agendas:controls.agendas,
    intentionDays:v9.intentionDays, replacement:v9.replacement, response:"first delivered return",
    source:fingerprint(files.map(path => [path,source(path)])) };
  return { ...data, sha256:fingerprint(data) };
}

export function prepareCancellations(input: string) {
  const { inputs, pin } = prepareCommitments(input);
  if (!same(pin,v9)) throw Error("Source drift");
  return { inputs, pin:descriptor() };
}
