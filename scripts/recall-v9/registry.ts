// Offline only. The caller supplies a frozen roster visible before any report.
// cast-names.ts is #71 at 4609423 with only its type import relocated.
import {resolveCastNames} from "./cast-names";

export type Entry = {id: string; name: string; aliases: string[]};
export type Registry = {actors: Entry[]; objects: Entry[]};
export type Refusal = {unresolved: string};
type Alias = {id: string; name: string};
type Hit = {id: string | null; start: number; end: number; name: string};
const tokens = (s: string) => [...s.matchAll(/[\p{L}\p{N}]+/gu)];
const key = (s: string) => tokens(s.normalize("NFKC").toLowerCase()).map(t => t[0]).join(" ");
const reserved = new Set(["will", "may", "can", "the", "and"]);
export function entries(rows: Entry[], people: boolean) {
  const ids = new Set<string>(), aliases: Alias[] = [];
  for (const {id, name, aliases: extra} of rows) {
    if (typeof id !== "string" || !id.trim() || id.trim() !== id || ids.has(id) || !Array.isArray(extra))
      throw Error("Bad registry entry");
    ids.add(id);
    for (const alias of new Set([name, ...extra].map(key))) {
      if (!alias) throw Error("Blank registry term");
      if (people && (alias.length < 2 || reserved.has(alias))) continue;
      aliases.push({id, name: alias});
    }
  }
  return aliases;
}

function index(aliases: Alias[]) {
  const map = new Map<string, string | null>();
  for (const {id, name} of aliases) map.set(name, map.has(name) ? null : id);
  const width = Math.max(0, ...aliases.map(a => a.name.split(" ").length));
  return (text: string) => {
    const words = tokens(text), hits: Hit[] = [];
    let last = -1;
    for (let start = 0; start < words.length; start++) {
      for (let end = Math.min(start + width, words.length); end > start; end--) {
        const name = words.slice(start,end).map(t => t[0].toLowerCase()).join(" ");
        // Bare numeric aliases are useful for a parsed room ID, never for a clock.
        if (!map.has(name) || /^\d+$/.test(name) || end <= last) continue;
        hits.push({id:map.get(name)!, name, start:words[start].index!,
                   end:words[end-1].index! + words[end-1][0].length});
        last = end;
        break;
      }
    }
    return hits;
  };
}

// Do not accept "silver" out of "silver watch" or the first name of an
// unlisted person. These boundary checks are conservative, not a full parser.
function fragment(text: string, hit: Hit, person: boolean) {
  const before = text.slice(0,hit.start).match(/([\p{L}\p{N}]+)\s+$/u)?.[1];
  const after = text.slice(hit.end).match(/^\s+([\p{L}\p{N}]+)/u)?.[1];
  const day = /^(monday|tuesday|wednesday|thursday|friday|saturday|sunday)$/i;
  if (person) {
    const capital = (s?:string) => s && /^\p{Lu}/u.test(s) && !day.test(s);
    return (capital(before) && !/^(on|by|from|for|that|when|then|did|was|saw|at|but|and|dr|mr|ms|mrs|inspector)$/i.test(before!))
      || capital(after);
  }
  return (before && !day.test(before) && !/^(the|a|an|this|that|his|her|their|in|into|inside|outside|of|at|on|to|over|from|occupied|entered|visited|checked|examined|inspected|reviewed|was|left|never|room|through)$/i.test(before))
    || (after && !day.test(after) && !/^(at|before|after|by|on|during|in|from|until|throughout|over|for|all|between|was|is|got|had|took|has|did|once|that|as|any|the|this|no|not|every|when|around|near|since|out|again|last|early|late|personally|some|exactly)$/i.test(after));
}

export function resolver(registry: Registry) {
  const people = entries(registry.actors,true), things = entries(registry.objects,false);
  const cast = resolveCastNames(people), actors = index(people), objects = index(things);
  const rooms = new Set(registry.objects.filter(o=>/^room \d+$/.test(key(o.name))).map(o=>o.id));
  return (original: string) => {
    const text = original.normalize("NFKC");
    const who = actors(text), what = objects(text), ids = cast("",text,"");
    if (!who.length) return {unresolved:"registry/unknown actor"} as const;
    const [a] = who;
    if (who.length !== 1 || !a.id || ids.length !== 1 || ids[0] !== a.id)
      return {unresolved:"registry/ambiguous actor"} as const;
    if (!what.length) return {unresolved:"registry/unknown object"} as const;
    const [o] = what;
    if (what.length !== 1 || !o.id) return {unresolved:"registry/ambiguous object"} as const;
    if (a.start < o.end && o.start < a.end) return {unresolved:"registry/overlap"} as const;
    if (fragment(text,a,true)) return {unresolved:"registry/actor boundary"} as const;
    if (fragment(text,o,false)) return {unresolved:"registry/object boundary"} as const;
    const room = rooms.has(o.id);
    const replacements = [{...a,value:"Zelia"},{...o,value:room ? "Room 342" : "pump"}];
    let masked = text;
    for (const h of replacements.sort((x,y)=>y.start-x.start))
      masked = masked.slice(0,h.start) + h.value + masked.slice(h.end);
    if (/\b(?:Zelia|342|pump)\b/i.test(replacements.reduce((s,h)=>s.slice(0,h.start)+" "+s.slice(h.end), text)))
      return {unresolved:"registry/placeholder collision"} as const;
    return {actor:a.id, object:o.id, actorSpan:a.name, objectSpan:o.name, masked, room};
  };
}
