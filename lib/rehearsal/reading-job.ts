import { runJudgment, type Judgment } from "../ai/judgment-run";
import { observerJudgment } from "../characters/reasoning-job";
import { allowedMoves } from "../characters/reasoning-pairs";
import { signals, type Proposal } from "../characters/reasoning-types";
import { checkContent } from "../characters/rule-review";
import type { Slot } from "./daily";
import { denialIssue, type ReadingIssue } from "./reading-status";
import type { EncounterObservation, EncounterReader } from "./reading-types";

type Services = Parameters<typeof runJudgment>[1];
type Reservation = {
  p_run: string; p_lease: string; p_kind: string; p_revision: number;
  p_actor: string; p_partner: string; p_actor_revision: number; p_partner_revision: number;
};
type Access = { uid: string; rules: string[]; knows: string; suspects: string };
type ReaderAPI = {
  reserve: (args: Reservation, signal: AbortSignal) => Promise<Access | null>;
  denial?: (signal: AbortSignal) => Promise<unknown>;
  generate: (job: Judgment<Proposal>, json: string, signal: AbortSignal) => ReturnType<Services["generate"]>;
  bill: (receipt: Parameters<Services["bill"]>[0], signal: AbortSignal) => Promise<void>;
};

function eligible(slot: Slot, input: EncounterObservation) {
  const { self, kind, standing } = input;
  return self.project === slot.project && input.day === slot.day && self.id !== input.partner &&
    [self.id, self.name, input.partner, input.partnerName, input.witnessed, input.aim].every(s => typeof s === "string" && s.trim()) &&
    [self.revision, input.partnerRevision, input.revision].every(n => Number.isSafeInteger(n) && n > 0) &&
    ((kind === "research" && standing === "peer") || (kind === "home" && standing === "shared")) &&
    input.allowed.length > 0 && input.allowed.every(move => allowedMoves(standing).includes(move)) &&
    [input.outlook, input.nextOutlook].every(value => ["open", "guarded", "strained"].includes(value)) &&
    Object.hasOwn(signals, input.signal) &&
    (self.stress === null || (Number.isInteger(self.stress) && Math.abs(self.stress) <= 100));
}

// One instance per leased run. Serialize even accidental parallel callers so
// a lost billing receipt stops the next side before it can make a reservation.
export function encounterReader(slot: Slot, lease: string, api: ReaderAPI, now = () => performance.now()): EncounterReader {
  const end = now() + 35_000;
  const seen = new Set<string>();
  let stopped = false;
  let tail = Promise.resolve();
  let denial: ReadingIssue | undefined;

  async function read(input: EncounterObservation, diagnose: boolean): Promise<Proposal | ReadingIssue> {
    if (stopped) return "receipt";
    if (!lease || !eligible(slot, input)) return "ineligible";
    if (end - now() < 5_000) return "timeout";
    const { self, kind, revision, partner, partnerRevision } = input;
    const key = JSON.stringify([kind, self.id]);
    if (seen.has(key)) return "ineligible";
    seen.add(key);

    // No character text crosses the service boundary unless this exact
    // observer and approved pair have won a unique, funded reservation.
    const signal = AbortSignal.timeout(2_000);
    let permit: Access | null;
    try {
      permit = await api.reserve({
        p_run: slot.id, p_lease: lease, p_kind: kind, p_revision: revision,
        p_actor: self.id, p_partner: partner, p_actor_revision: self.revision, p_partner_revision: partnerRevision,
      }, signal);
    } catch {
      return signal.aborted ? "timeout" : "unavailable";
    }
    if (permit === null) {
      // At most one short status read per lease, only after a confirmed refusal.
      // This is a schedule-level hint, never a substitute for a reservation.
      if (diagnose && api.denial && !denial && end - now() > 1_000) {
        try {
          denial = denialIssue(await api.denial(AbortSignal.timeout(1_000)));
        } catch {
          denial = "denied";
        }
      }
      return denial ?? "denied";
    }
    if (!permit || typeof permit.uid !== "string" || !permit.uid.trim()) return "ineligible";
    const { uid, rules, knows, suspects } = permit;
    const knowledge = { knows, suspects, conceals: "", misbeliefs: "", unknown: "" };
    if (checkContent({ rules, knowledge, moves: {} })) return "ineligible";
    const job = observerJudgment(slot.project, slot.day, { ...input, self: { ...self, rules, knowledge } });
    let request: AbortSignal | undefined;
    let received = false;
    return runJudgment(job, {
      // The worker has no browser session. The RPC already checked the
      // director, clock, job, revisions and both budgets under lock.
      session: async () => ({ uid, director: true, available: true, openDay: slot.day }),
      reserveReading: async () => end - now() > 2_000,
      generate: async json => {
        const ms = Math.max(1, Math.floor(Math.min(6_000, end - now() - 2_000)));
        request = AbortSignal.timeout(ms);
        const reply = await api.generate(job, json, request);
        received = true;
        return reply;
      },
      async bill(receipt) {
        try {
          await api.bill(receipt, AbortSignal.timeout(2_000));
        } catch {
          stopped = true;
          throw Error("Rehearsal receipt unavailable");
        }
      },
    }).catch((): ReadingIssue => {
      if (stopped) return "receipt";
      if (received) return "invalid";
      if (request?.aborted || (!request && end - now() <= 2_000)) return "timeout";
      return "unavailable";
    });
  }

  return (input, fallback) => {
    const result = tail.then(async () => {
      const outcome = await read(input, !!fallback).catch(() => "unavailable" as const);
      if (typeof outcome !== "string") return outcome;
      fallback?.(outcome);
      return null;
    }).catch(() => null);
    tail = result.then(() => undefined);
    return result;
  };
}
