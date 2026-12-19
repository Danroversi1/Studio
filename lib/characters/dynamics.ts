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

// Only return known reasons. Database diagnostics may include private row details.
export function dynamicsError(message: string, code: string): string {
  if (code === "42501") return "Director access is required.";
  if (code === "23514") return "Check the allowed scores and enter a reason of 1 to 500 characters.";
  switch (message) {
    case "Day changed":
      return "The story day changed. Reload to review the open day.";
    case "Temperament changed":
      return "Temperament changed in another editor. Reload before saving your changes.";
    case "Later score exists":
      return "A later score was recorded for this character today. You can no longer withdraw this beat.";
    case "Ledger changed":
      return "The score history changed. Reload and check the recorded change before trying again.";
    case "Beat changed":
    case "Already approved":
      return "This beat was approved or withdrawn elsewhere. Reload to see the latest decision.";
    case "Preview changed or no movement":
      return "The response changed or has no effect. Reload and preview it again before approval.";
    case "Rule unavailable or day already scored":
    case "Exchange unavailable or day already scored":
      return "That response is unavailable or today has already been scored. Reload to check your options.";
    case "Reason required":
      return "Enter a reason of 1 to 400 characters.";
    case "Choose a response":
      return "Select a change in stress or happiness.";
    case "Tracked character required":
      return "This character is no longer tracked. Return to the briefing and choose another character.";
    default:
      return "Couldn’t confirm the change. Reload and check the current state before trying again.";
  }
}
