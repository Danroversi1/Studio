"use server";

import { privateJudgment } from "@/lib/ai/private-judgment";
import { readingJob } from "@/lib/characters/reasoning-job";
import type { Proposal, ReadingRequest } from "@/lib/characters/reasoning-types";
import { loadReasoning } from "./data";

// No calls on page load, editing, preview or comparison. The shared private
// judge rechecks auth, day and budget and must reserve before every request.
export async function draftReading(request: ReadingRequest): Promise<Proposal | null> {
  try {
    const data = await loadReasoning(request.project);
    const job = readingJob(data, request);
    return await privateJudgment(job);
  } catch {
    // Never surface provider errors or log a private input. No automatic retry.
    return null;
  }
}
