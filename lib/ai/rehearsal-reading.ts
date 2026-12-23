import "server-only";
import type { supabaseService } from "../supabase/server";
import type { Slot } from "../rehearsal/daily";
import type { EncounterReader } from "../rehearsal/reading-types";
import { encounterReader } from "../rehearsal/reading-job";
import { aiConfigured } from "./configured";
import { anthropicClient } from "./client";
import { generateJudgment } from "./private-judgment";

export function scheduledReader(db: ReturnType<typeof supabaseService>, slot: Slot, lease: string): EncounterReader {
  if (!aiConfigured()) return async (_, fallback) => {
    fallback?.("unconfigured");
    return null;
  };
  return encounterReader(slot, lease, {
    async reserve(args, signal) {
      const { data, error } = await db.rpc("reserve_rehearsal_reading", args).abortSignal(signal).retry(false);
      if (error) throw Error("Rehearsal reservation unavailable");
      return data;
    },
    async denial(signal) {
      const { data, error } = await db.rpc("rehearsal_reading_denial", {
        p_run: slot.id, p_lease: lease,
      }).abortSignal(signal).retry(false);
      return error ? null : data;
    },
    generate: (job, json, signal) => generateJudgment(anthropicClient(), job, json, signal),
    async bill(receipt, signal) {
      const { error } = await db.rpc("sim_charge", receipt).abortSignal(signal).retry(false);
      if (error) throw Error("Rehearsal receipt unavailable");
    },
  });
}
