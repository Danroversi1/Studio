import type { Signal } from "./concern-evidence";

export type Reaction = {
  character: string;
  name: string;
  root: string;
  title: string;
  kind: string;
  intensity: number;
  through: string;
  test: string;
  signal: Signal;
};

export function briefing(rows: Reaction[]) {
  const groups = new Map<string, Reaction[]>();
  for (const row of rows) {
    const { key, date } = row.signal;
    if (date > row.through) continue;
    // Never combine separate contracts or compare different closes. News must
    // match the item AND headline, not just similar words across private feeds.
    const id = JSON.stringify([key, date]);
    const group = groups.get(id) ?? [];
    if (!group.some((r) => r.root === row.root)) group.push(row);
    groups.set(id, group);
  }
  return Array.from(groups, ([id, reactions]) => {
    reactions.sort((a, b) => b.intensity - a.intensity || a.root.localeCompare(b.root));
    const lead = reactions[0];
    const up = reactions.filter((r) => r.signal.suggested === "reinforce");
    const down = reactions.filter((r) => r.signal.suggested === "counter");
    const a = up.find((r) => down.some((d) => d.character !== r.character));
    const b = a && down.find((d) => d.character !== a.character);
    const partner = reactions.find((r) => r.character !== lead.character);
    const contrast = !!(a && b);
    const scene =
      a && b
        ? `What if ${a.name} felt more urgency about “${a.title}” just as ${b.name} began to feel less pressure about “${b.title}”? If they could run only one test today, which would they choose, and who would have to wait?\n\n${a.name}’s test — ${a.test}\n${b.name}’s test — ${b.test}`
        : partner
          ? `Ask ${lead.name} and ${partner.name} to choose which question gets investigated first. What does ${partner.name} risk by letting “${lead.title}” take priority over “${partner.title}”?`
          : `Give ${lead.name} a deadline before they can settle “${lead.title}”. What do they commit to before they know enough?\nWhat would settle it\n${lead.test}`;
    return { id, reactions, contrast, scene, signal: lead.signal, shared: !!partner };
  }).sort(
    (a, b) =>
      Number(b.contrast) - Number(a.contrast) ||
      Number(b.shared) - Number(a.shared) ||
      b.signal.date.localeCompare(a.signal.date) ||
      b.reactions[0].intensity - a.reactions[0].intensity ||
      a.id.localeCompare(b.id),
  );
}
