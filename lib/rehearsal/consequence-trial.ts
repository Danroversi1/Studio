// Offline only. No model, browser input, service role or film writes.
import { createHash } from "node:crypto";
import { attributionRequest, attributionSystem } from "./attribution";
import { run } from "./engine";
import { compareLearning, type Probe } from "./learning";
import { rehearsalRetests, retestCalendar } from "./retest-schedule";
import { sensitivity, sensitivityTable, type Plan } from "./sensitivity";
import { DAYS, type Seed } from "./types";

const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const version = "consequence-trial-1";
type Link = { receipt: string; request: string; decision: string; probe?: string };
export type Review = { id: string; input: unknown; reply: unknown };

function questions({ opening }: Plan) {
  return opening.observations.flatMap((o) => {
    const request = attributionRequest(opening, o.id);
    return request ? [{ id: o.id, input: request.input }] : [];
  });
}

// Rebuild the strict rehearsal. Preserve all of the original decisions, probes
// and personal draws. A live, authorized caller would have to rebuild both
// inputs itself. These private files are not a network protocol.
export function prepareConsequences(seed: Seed, original: Plan) {
  const { firstDay, actors } = original;
  const parent = sensitivity(original).openingHash;
  if (firstDay !== seed.day || actors.some((id) => !seed.actors.some((a) => a.id === id)))
    throw Error("Different rehearsal");
  const opening = structuredClone(original.opening);
  const plan = { firstDay, actors: [...actors], opening };
  const result = run(seed);
  const cases = rehearsalRetests(seed, result);
  const links: Link[] = [];
  for (const record of cases) {
    for (const d of record.deliveries) {
      if (!actors.includes(d.actor)) continue;
      const request = record.requests.find((r) => r.id === d.request)!;
      // Independently require the actor's own decision, witness and exact
      // source in the frozen learning schedule. A policy probe cannot qualify.
      const matches = opening.decisions.filter(
        (a) =>
          a.actor === d.actor &&
          a.day === request.day &&
          a.action === "verify" &&
          opening.observations.some(
            (o) => o.id === a.fact && o.actor === a.actor && o.day === a.day && o.outcome === record.subject,
          ) &&
          opening.witnesses.some((w) => w.actor === a.actor && w.decision === a.id && w.day === a.day),
      );
      if (
        matches.length !== 1 ||
        opening.observations.some((o) => o.actor === d.actor && o.outcome === d.outcome)
      )
        throw Error("Unmatched or duplicate retest");
      const [{ id: decision, actor, situation }] = matches;
      const receipt = JSON.stringify(["receipt", actor, d.outcome]);
      opening.observations.push({ id: receipt, actor, day: d.day, outcome: d.outcome, text: d.text });
      const link: Link = { receipt, request: request.id, decision };
      links.push(link);
      // Ask on the next day only. Prefer an existing choice. Never invent
      // someone to tell or convert this question into an executed decision.
      const day = d.day + 1;
      if (day >= firstDay + DAYS) continue;
      const existing = opening.probes.find(
        (p) => p.actor === actor && p.day === day && p.situation === situation,
      );
      if (existing) link.probe = existing.id;
      else {
        const probe: Probe = {
          id: JSON.stringify(["follow-up", actor, situation, day]),
          actor,
          situation,
          day,
          fact: receipt,
        };
        opening.probes.push(probe);
        link.probe = probe.id;
      }
    }
  }
  const audit = {
    version,
    system: attributionSystem,
    parent,
    seedHash: hash(seed),
    pathHash: hash(result),
    calendar: retestCalendar(seed),
    cases,
    links,
    plan,
  };
  return freeze(audit);
}

type Audit = {
  version: string;
  system: string;
  parent: string;
  seedHash: string;
  pathHash: string;
  calendar: string;
  cases: ReturnType<typeof rehearsalRetests>;
  links: Link[];
  plan: Plan;
};

function freeze(audit: Audit) {
  const { rows, openingHash } = sensitivity(audit.plan);
  const data = { audit, openingHash, preflight: sensitivityTable(rows), questions: questions(audit.plan) };
  return { ...data, fingerprint: hash(data) };
}

// The reviewer gets the system instruction and one input at a time.
// Do not disclose links, outcome keys, fingerprints or the other questions.
export function replayConsequences(prepared: ReturnType<typeof freeze>, replies: Review[]) {
  const { audit, fingerprint, ...report } = prepared;
  const check = freeze(audit);
  if (
    audit.version !== version ||
    audit.system !== attributionSystem ||
    check.fingerprint !== fingerprint ||
    hash({ audit, ...report }) !== fingerprint
  )
    throw Error("Preflight changed");
  if (replies.length !== check.questions.length || new Set(replies.map((r) => r.id)).size !== replies.length)
    throw Error("Incomplete review");
  const { opening } = audit.plan;
  const attributions = check.questions.map(({ id, input }) => {
    const review = replies.find((r) => r.id === id);
    if (!review || hash(input) !== hash(review.input)) throw Error("Different observer input");
    return attributionRequest(opening, id)!.parse(review.reply);
  });
  const result = compareLearning({ ...opening, attributions });
  const controls = audit.links.map(({ receipt, decision, probe }) => {
    // Hold the calendar fixed. A missing receipt also removes knowledge
    // of that fact. Suppress only its lesson for a second, matched control.
    const rest = attributions.filter((a) => a.observation !== receipt);
    const noLesson = compareLearning({ ...opening, attributions: rest });
    const removed = compareLearning({
      ...opening,
      observations: opening.observations.filter((o) => o.id !== receipt),
      attributions: rest,
    });
    const credited = attributions.find((a) => a.observation === receipt)?.decision;
    return {
      receipt,
      issuedBy: decision,
      credited: credited || null,
      choices: result.choices
        .filter((c) => c.id === probe || c.lessons.includes(receipt) || c.fact === receipt)
        .map((c) => ({
          id: c.id,
          off: c.off,
          on: c.on,
          withoutLesson: noLesson.choices.find((p) => p.id === c.id)!.on,
          withoutReceipt: removed.choices.find((p) => p.id === c.id)!.on,
        })),
    };
  });
  return { ...result, controls, replayHash: hash([fingerprint, replies, result, controls]) };
}
