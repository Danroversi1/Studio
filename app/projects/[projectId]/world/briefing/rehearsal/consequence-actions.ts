"use server";

import { judgeOutcome } from "@/lib/rehearsal/attribution-server";
import { consequencePages, replayReading, type ConsequenceResult } from "@/lib/rehearsal/consequence-page";
import { loadSeed } from "./data";

// Browser sends an opaque selection only. The server alone supplies the
// observer, prior, goal, evidence and possible action to the existing judge.
export async function readConsequence(project: string, key: string): Promise<ConsequenceResult> {
  const changed = { error: "This rehearsal changed. Reload to check it again." };
  if (
    typeof project !== "string" ||
    !/^[0-9a-f-]{36}$/i.test(project) ||
    typeof key !== "string" ||
    !/^[0-9a-f]{64}$/.test(key)
  )
    return changed;
  try {
    const seed = await loadSeed(project);
    const job = consequencePages(project, seed).jobs.find((j) => j.page.key === key);
    if (!job) return changed;
    const reply = await judgeOutcome(project, seed.day, job.opening, job.event.receipt.id);
    if (!reply) return changed;
    const fresh = await loadSeed(project);
    if (!consequencePages(project, fresh).jobs.some((j) => j.page.key === key)) return changed;
    return replayReading(project, fresh, key, reply).result;
  } catch {
    return { error: "No reading is available. Check the film budget and run history before trying again." };
  }
}
