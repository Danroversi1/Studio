export type Rule = {
  id: string;
  label: string;
  stress: number;
  happiness: number;
  tendency: string | null;
  relief: string | null;
};
export type Contact = { id: string; label: string; trust: number; opening: number; reason: string };
export type Choice = {
  mode: "trigger" | "quiet" | "contact";
  id?: string;
  stress?: number;
  happiness?: number;
};
export type Beat = {
  name: string;
  character: string;
  day: number;
  mode: Choice["mode"];
  source: Rule | Contact | null;
  stress: number;
  happiness: number;
  ds: number;
  dh: number;
  baseStress: number;
  baseHappiness: number;
  rate: number;
  threshold: number;
  fears: { id: string; title: string; level: number }[];
  burden: number;
  busy: boolean;
  voice: string | null;
};
export type Temperament = {
  version: number;
  stress: number;
  happiness: number;
  recovery: number;
  threshold: number;
  rationale: string;
};
export type Review = { profile: Temperament } & (
  { preview: Beat; rules: Rule[]; contacts: Contact[] } | { saved: Beat; note: string; id: string }
);

export function direction({
  stress,
  ds,
  threshold,
  voice,
  source,
}: Pick<Beat, "stress" | "ds" | "threshold" | "voice" | "source">) {
  const high = stress + ds >= threshold;
  const was = stress >= threshold;
  const line =
    source && "tendency" in source ? (high ? source.tendency : ds < 0 ? source.relief : null) : null;
  return {
    label: high
      ? was
        ? "Still under pressure"
        : "Breaking point reached"
      : was
        ? "Pressure lifts"
        : "Below breaking point",
    voice: high ? voice?.trim() || "Try a shorter answer. Leave the explanation unfinished." : null,
    action:
      line?.trim() ||
      (high
        ? "What would they do now that they would usually stop themselves from doing?"
        : was
          ? "Give them a second thought. Which decision would they reconsider?"
          : "What can they afford to leave unsaid?"),
  };
}
