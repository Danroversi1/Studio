import {readFileSync} from "node:fs";
import {exchangeExamples} from "./exchange-source";
import {resolver, entries, type Registry} from "./registry";
import {structuredExamples} from "./source";

const {registry, texts}: {registry: Registry; texts: string[]} = JSON.parse(readFileSync(0,"utf8"));
const read=resolver(registry);
process.stdout.write(JSON.stringify({
  spans:texts.map(read),
  people:entries(registry.actors,true), things:entries(registry.objects,false),
  controls:{structured:structuredExamples(), exchange:exchangeExamples()}
}));
