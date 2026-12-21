import { responseWeight, viewBefore } from "./exchange-memory";
import type { RetestRequest } from "./retests";
import type { Actor, Run } from "./types";

export type Contact = { id: string; concern: string; why: string; cautious?: boolean };

// A separate draw per contact keeps unrelated cast changes and reordering
// from breaking a tie differently. Never advance the policy or lab draw.
function tie(seed: string, { actor, day, subject }: RetestRequest, id: string) {
  let rank = 2166136261;
  for (const ch of JSON.stringify(["retest-contact-v1", seed, actor, day, subject, id]))
    rank = Math.imul(rank ^ ch.codePointAt(0)!, 16777619);
  return rank >>> 0;
}

export function witnesses(path: Run, request: RetestRequest) {
  const { actor, day, subject } = request;
  const candidates = new Map<string, string>();
  const asked = new Set<string>();
  // Only actual encounters establish an eligible correspondent.

  for (const scene of path.scenes) {
    if (scene.day > day || (scene.left !== actor && scene.right !== actor)) continue;
    const id = scene.left === actor ? scene.right : scene.left;
    if (id === actor) continue;
    const self = scene.readings.find((r) => r.observer === actor && r.target === id);
    const peer = scene.readings.find((r) => r.observer === id && r.target === actor);
    if (!self || !peer) continue;
    const source = (who: string, seen?: number) => {
      if (seen == null || seen > scene.day || seen < scene.day - 1) return;
      const cue = path.steps.find((s) => s.actor === who && s.day === seen)?.cue;
      return cue?.type === "Report" && cue.id === subject ? cue : undefined;
    };
    const cue = source(id, peer.sourceDay);
    if (!cue || !source(actor, self.sourceDay)) continue;
    // Count only a directly witnessed ask in this discussion. Neither
    // earlier access to the article nor a guess establishes who asked.
    if (self.observed === "verify") asked.add(id);
    if (
      scene.day === day &&
      self.sourceDay === day &&
      self.observed !== "pause" &&
      peer.observed === "verify"
    )
      candidates.set(id, cue.concern);
  }

  return { candidates, asked };
}

export function selectContact(
  path: Run,
  request: RetestRequest,
  person: Actor,
  seed: string,
  actingDay?: number,
): Contact | undefined {
  const { actor } = request;
  if (person.id !== actor) return;
  const { candidates, asked } = witnesses(path, request);
  const ranked = Array.from(candidates, ([id, concern]) => {
    const learned = actingDay === undefined ? undefined : viewBefore(path, actor, id, actingDay);
    const original = person.views.find((v) => v.partner === id);
    const view =
      learned && learned.view.trust != null
        ? { trust: learned.view.trust, respect: learned.view.respect }
        : original;
    // An unrated contact never displaces a trusted one. For an old snapshot
    // with trust alone, use only that rating. Never borrow the reverse view.
    const tier = !view ? 1 : view.trust < 50 ? 0 : 2;
    const score = view ? (view.trust + (view.respect ?? view.trust)) / 2 : 0;
    const change = learned ? responseWeight(learned.view) : 0;
    return {
      id,
      concern,
      view,
      tier,
      score: score + change,
      learned,
      change,
      raised: Number(asked.has(id)),
      draw: tie(seed, request, id),
    };
  });
  const compare = (a: (typeof ranked)[number], b: (typeof ranked)[number]) =>
    b.tier - a.tier || b.score - a.score || b.raised - a.raised;
  const [first, next] = ranked.sort(
    (a, b) => compare(a, b) || a.draw - b.draw || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
  if (!first) return;
  const { id, concern, view, raised, learned, change } = first;
  const opening = ranked.some((r) => r.learned) ? selectContact(path, request, person, seed) : undefined;
  const displaced = opening && opening.id !== id ? ranked.find((r) => r.id === opening.id) : undefined;
  const why = [
    next ? "Several people discussed this report." : "One person discussed this report with the sender.",
    view
      ? "Sender’s trust " + view.trust + (view.respect == null ? "." : " and respect " + view.respect + ".")
      : "No rating from the sender.",
    learned &&
      change !== 0 &&
      "Day " + learned.day + " response history adjusted this contact’s rank by " + change + ".",
    displaced &&
      "Exchange history changed which contact ranked first." +
        (displaced.learned
          ? " The previous leader’s last update was on Day " + displaced.learned.day + "."
          : ""),
    raised && "The sender heard this person ask for evidence.",
    next && !compare(first, next) && "A seeded draw broke the tie.",
  ]
    .filter(Boolean)
    .join(" ");
  return { id, concern, why, ...(view && view.trust < 50 && actingDay !== undefined && { cautious: true }) };
}
