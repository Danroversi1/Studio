import type { Actor, Pressure, Seed, Tactic } from "./types";

export type MoveRow = {
  project_id: string;
  character_id: string;
  day: number;
  moves: Record<string, Tactic>;
};

export const directed = (move: Tactic) => move === "plan" || move === "probe" || move === "press";

// Only actors and concerns already in the rehearsal can receive a direction.
// Never attach the reviewing director's private rules, knowledge or notes.
export function openingPolicy(project: string, day: number, actors: Actor[], rows: MoveRow[]): NonNullable<Seed["intentPolicy"]> {
  const moves = [];
  for (const a of actors) {
    const row = rows.find(r => r.project_id === project && r.day === day && r.character_id === a.id);
    if (!row) continue;
    for (const concern of a.concerns) {
      const tactic = row.moves[concern.id];
      if (tactic && ["probe","plan","verify","consult","pause","press"].includes(tactic))
        moves.push({ actor: a.id, concern: concern.id, tactic });
    }
  }
  return { version: 1, moves };
}

// Only the actor's own aim and settlement condition are available. Never
// extract authority from an aspiration, a private beat, or a partner's motives.
export function openingMove(c: Pick<Pressure, "title" | "test">, partners: string[], approved?: Tactic) {
  const text = c.title + " " + c.test;
  const one = partners.length === 1;
  if (approved) {
    if (directed(approved) && !one)
      return { tactic: "pause", why: "This request needs one clearly named person." } as const;
    return { tactic: approved, why: "The director chose this approach for this concern." } as const;
  }
  if (/\b(?:disprove|falsif\w*|prove .{1,60} wrong|change (?:\w+ )?minds?|competing explanations)\b/i.test(text)) {
    return one
      ? { tactic: "probe", why: "A useful test needs a result that could change either person’s mind." } as const
      : { tactic: "verify", why: "Look for a result that could disprove the claim." } as const;
  }
  if (one && /\b(?:our future|make plans together|time together|promise|commitment|follow(?:s|ing)? through)\b/i.test(text)
      && /\b(?:together|our future|work intervenes|time off|weekend)\b/i.test(text))
    return { tactic: "plan", why: "A shared plan needs a commitment both people can keep." } as const;
  if (/\b(?:evidence|tests?|evaluat\w*|review|verify|verif\w+|check|corroborat\w*|source|proof|trace\w*|reproduc\w*|confirm\w*|monitored|unmonitored|threshold)\b/i.test(text))
    return { tactic: "verify", why: "The answer depends on evidence that still needs checking." } as const;
  if (one || /\b(?:help|advice|guidance|second opinion|consult\w*)\b/i.test(text))
    return { tactic: "consult", why: "Another perspective could clarify the next step." } as const;
  return { tactic: "pause", why: "The aim alone gives no clear next step." } as const;
}
