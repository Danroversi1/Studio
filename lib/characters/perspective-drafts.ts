import { openingMove } from "../rehearsal/opening-moves";
import { resolveCastNames } from "../rehearsal/cast-names";
import { concernsAt, type Entry, type Target } from "./concerns";
import type { PerspectiveDesk, expectations } from "./perspectives";

type View = { id: string; speaker: string; partner: string; trust: number; day: number; seq: number };
export type Draft = {
  source: string;
  interpretation: string;
  partner: string | null;
  expectation: (typeof expectations)[number] | null;
  view: string | null;
  viewDay: number | null;
};

// A settlement test suggests a question, never the answer. Neither evidence
// notes nor the words of a private test are copied into the draft.
const resolutions: [RegExp, string][] = [
  [/\b(?:unmonitored|monitored|monitoring)\b/, "Would the result hold if nobody seemed to be watching?"],
  [
    /\b(?:safety threshold|safety standard)\b/,
    "Would I still make this choice under the original safety standard?",
  ],
  [
    /\b(?:shut (?:it |the system )?down|oversight)\b/,
    "Who could actually call a halt if something went wrong?",
  ],
  [/\b(?:reproduc\w+|replicat\w+)\b/, "Could someone else repeat the result under real conditions?"],
  [/\b(?:harm|damage)\b/, "Could an independent review trace any harm back to a particular decision?"],
  [
    /\b(?:corroborat\w+|attribution|origin of the claim)\b/,
    "Can I trace this claim to a second, independent source?",
  ],
  [/\b(?:correction|uncertainty)\b/, "Where could a possibility begin to sound like a fact?"],
  [/\b(?:change .{0,12}minds?|disprove)\b/, "What result would make me change my mind?"],
  [
    /\b(?:follows? through|promises?|commitments?)\b/,
    "What would it take to keep a promise when it becomes inconvenient?",
  ],
];

function reading(root: Entry, last: Entry) {
  const fear = root.kind === "Fear";
  const change = {
    open: fear ? "I can’t rule this out yet." : "This feels possible, though I can’t count on it yet.",
    reinforce: fear ? "Waiting feels riskier than it did." : "I have more reason to pursue this now.",
    counter: fear
      ? "I’m less worried than before, but I still have doubts."
      : "I’m less sure this will work.",
    reopen: "I thought I could put this behind me. Now I need to look again.",
    resolve: "",
  }[last.action];
  const test = root.settle_when?.toLowerCase() ?? "";
  const question =
    resolutions.find(([pattern]) => pattern.test(test))?.[1] ??
    (fear ? "What could put my doubts to rest?" : "What small step would tell me if this is worth pursuing?");
  return change + " " + question;
}

// Suggest a fallible projection only for a single named person with a
// relationship in the observer's direction. No partner profile or motives.
export function draftReadings(
  target: Target,
  observer: string,
  day: number,
  entries: Entry[],
  desk: PerspectiveDesk,
  views: View[],
): Draft[] {
  const named = resolveCastNames([{ id: target.character, name: observer }, ...desk.partners]);
  const seen = new Set(
    desk.rows
      .filter((r) => r.project_id === target.project && r.character_id === target.character && r.day <= day)
      .map((r) => r.source_id),
  );
  const drafts: Draft[] = [];
  for (const { root, last, resolved, intensity } of concernsAt(entries, day)) {
    // Corrections stay quiet. The director can still record a replacement.
    if (!root.kind || !root.title || resolved || !intensity || seen.has(last.id)) continue;
    const names = named(target.character, root.title, root.settle_when ?? "");
    const view =
      names.length === 1
        ? views
            .filter((v) => v.speaker === target.character && v.partner === names[0] && v.day <= day)
            .sort((a, b) => b.day - a.day || b.seq - a.seq)[0]
        : undefined;
    // A concern's category says nothing about the other person's authority.
    // Suggest only an existing, compatible prediction. Otherwise leave it open.
    const approach = openingMove({ title: root.title, test: root.settle_when ?? "" }, names).tactic;
    const expectation = !view ? null : view.trust < 50 ? "hold back"
      : approach === "verify" ? "ask for evidence"
      : approach === "consult" ? "ask for help" : null;
    drafts.push({
      source: last.id,
      interpretation: reading(root, last),
      partner: expectation && view ? view.partner : null,
      view: expectation && view ? view.id : null,
      viewDay: expectation && view ? view.day : null,
      expectation,
    });
  }
  return drafts;
}

// A stale or modified card cannot be accepted as Studio's suggestion.
// Returning the server copy keeps unrecognized fields out of the write.
export function checkedDraft(current: Draft[], selected: Draft) {
  return current.find(
    (d) =>
      d.source === selected?.source &&
      d.view === selected.view &&
      d.interpretation === selected.interpretation &&
      d.partner === selected.partner &&
      d.expectation === selected.expectation &&
      d.viewDay === selected.viewDay,
  );
}
