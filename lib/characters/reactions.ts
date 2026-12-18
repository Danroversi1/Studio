import { activeValues, type Beat } from "./room";

// Only public wording is suitable for copying into the simulation's rule book.
export function reactionIdeas(beats: Beat[], day: number) {
  const groups = new Map<string, Beat[]>();
  const outcomes = new Map<string, Set<number>>();
  const clean = (text: string) => text.trim().replace(/\s+/g, " ");
  const key = (b: Beat) => clean(b.body).toLowerCase().replace(/[.!?]+$/, "");
  const values = activeValues(beats, day);
  for (const v of values) groups.set(v.id, []);
  for (const b of beats) {
    if (b.day > day || b.kind !== "Stake" || !b.parent_id || !groups.has(b.parent_id)) continue;
    groups.get(b.parent_id)!.push(b);
    const sign = Math.sign(b.details.weight ?? 0);
    if (!sign) continue;
    const signs = outcomes.get(key(b)) ?? new Set<number>();
    signs.add(sign);
    outcomes.set(key(b), signs);
  }
  return values.map(value => {
    const principle = clean(value.body);
    const rule = `When events threaten the principle “${principle}”, they feel tense. Seeing it upheld brings relief.`;
    const stakes = groups.get(value.id)!.map(stake => {
      const sign = Math.sign(stake.details.weight ?? 0);
      const mixed = outcomes.get(key(stake))?.size === 2;
      const future = clean(stake.body);
      const response = sign < 0
        ? "they feel more stressed. A setback for that outcome brings relief."
        : "they feel hopeful. A setback for that outcome brings disappointment.";
      return {
        stake, mixed,
        rule: sign && !mixed ? `When evidence makes this future more likely — “${future}” — ${response}` : null,
      };
    });
    return { value, rule, stakes };
  });
}
