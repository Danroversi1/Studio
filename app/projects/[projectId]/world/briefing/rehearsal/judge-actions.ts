"use server";

import { privateJudgment } from "@/lib/ai/private-judgment";
import {
  compareReports,
  relevanceSchema,
  relevanceSystem,
  type Comparison,
} from "@/lib/rehearsal/judge-batches";
import { loadReview } from "./data";

export type ReviewResult = { rows: Comparison[] } | { error: string };

// Inputs consist only of a project and an opaque selector for a server-built
// page. Only the signed-in director can load it. No supplied titles or prompts.
export async function judgeReports(project: string, key: string): Promise<ReviewResult> {
  const changed = { error: "These reports or concerns changed. Reload the rehearsal." };
  if (typeof project !== "string" || typeof key !== "string" || !/^[0-9a-f]{64}$/.test(key)) return changed;
  try {
    const { seed, batches } = await loadReview(project);
    const batch = batches.find((b) => b.page.key === key);
    if (!batch || batch.page.oversized) return changed;
    const rows = await privateJudgment({
      project,
      day: seed.day,
      purpose: "relevance",
      system: relevanceSystem,
      schema: relevanceSchema,
      input: batch.input,
      parse: (raw) => compareReports(batch, raw),
      maxTokens: 2200,
    });
    // A revision or lost access during the call must not yield an old answer.
    const current = await loadReview(project);
    if (!current.batches.some((b) => b.page.key === key)) return changed;
    return { rows };
  } catch {
    return {
      error: "The private comparison is unavailable. Check the film budget and run history before retrying.",
    };
  }
}
