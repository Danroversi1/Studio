// Project a synthetic archive through Story Time before any text model sees it.
// The source is provenance. It cannot identify the person speaking in the text.
import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { checkedSnapshot, observed } from "../../lib/rehearsal/story-records";
import { makeCase, cut } from "../recall-cases";
import { checkArchive } from "../witnessed-hunches";

type Item = {id:string; text:string};
type Packet = {queries: Item[]; memories: Item[]};

function project(f: Packet) {
  if (f.memories.length !== 5 || f.queries.length !== 2) throw Error("Bad family");
  const rows = f.queries.map(q => {
    const {input, permitted} = makeCase(0, [q.text, "unused", "unused", q.text], false);
    for (const [i, m] of f.memories.entries())
      input.facts[i].text = JSON.stringify({words:m.text, importance:.5});
    const snapshot = checkedSnapshot(input, input);
    checkArchive(snapshot.facts);
    const visible = observed(snapshot, cut).filter(x => x.received.day < cut.day ||
      (x.received.day === cut.day && x.received.beat < cut.beat));
    if (!isDeepStrictEqual(visible.map(x => x.id).sort(), permitted)) throw Error("Scope changed");
    return visible.map(x => {
      const original = f.memories[permitted.indexOf(x.id)];
      const text = JSON.parse(x.text).words;
      if (text !== original.text) throw Error("Edited memory");
      return {id:original.id, text, occurred:x.occurred, received:x.received,
        source:x.source, sourceRef:x.sourceRef, reader:cut.reader};
    });
  });
  if (!isDeepStrictEqual(rows[0], rows[1])) throw Error("Receipt depended on question");
  return rows[0];
}

const packets: Packet[] = JSON.parse(readFileSync(0,"utf8"));
process.stdout.write(JSON.stringify(packets.map(project)));
