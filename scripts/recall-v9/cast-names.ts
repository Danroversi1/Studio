import type { Actor } from "../../lib/rehearsal/types";

// Keep the registered resolver's word boundaries and exclusions. A blank on
// either side lets adjacent mentions share a boundary without consuming it.
const normalize = (text: string) =>
  " " + text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim() + " ";

export function resolveCastNames(actors: Pick<Actor, "id" | "name">[]) {
  const names = new Map<string, string | null>();
  for (const actor of actors) {
    const name = normalize(actor.name);
    if (name.trim().length <= 1 || ["will", "may", "can", "the", "and"].includes(name.trim())) continue;
    names.set(name, names.has(name) ? null : actor.id);
  }

  return (own: string, title: string, test: string) => {
    const partners = new Set<string>();
    for (const field of [normalize(title), normalize(test)]) {
      const mentions: { start: number; end: number; id: string | null }[] = [];
      for (const [name, id] of names) {
        for (let start = field.indexOf(name); start !== -1; start = field.indexOf(name, start + 1))
          mentions.push({ start, end: start + name.length, id });
      }
      // Longest first at each position. A contained name is never a separate
      // mention, even when the full name belongs to us or is ambiguous.
      mentions.sort((a, b) => a.start - b.start || b.end - a.end);
      let end = 0;
      for (const mention of mentions) {
        if (mention.end <= end) continue;
        end = mention.end;
        if (mention.id !== null && mention.id !== own) partners.add(mention.id);
      }
    }
    return [...partners].sort();
  };
}
