import { scheduledReader } from "@/lib/ai/rehearsal-reading";
import { prepareDaily } from "@/lib/rehearsal/daily-worker";
import { supabaseService } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const headers = { "Cache-Control": "no-store" };
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`)
    return Response.json({ error: "Unauthorized" }, { status: 401, headers });

  const counts = { complete: 0, skipped: 0, failed: 0 };
  try {
    const db = supabaseService();
    let cursor: string | undefined;
    for (;;) {
      const query = db.from("rehearsal_schedules").select("project_id,generation")
        .eq("enabled", true).order("project_id").limit(4);
      const page = await (cursor ? query.gt("project_id", cursor) : query);
      if (page.error || !page.data) throw Error("Schedule read failed");
      if (!page.data.length) break;
      await Promise.all(page.data.map(async ({ project_id, generation }) => {
        const outcome = await prepareDaily(project_id, generation, scheduledReader).catch(() => "failed" as const);
        counts[outcome]++;
      }));
      cursor = page.data[page.data.length - 1].project_id;
    }
    return Response.json(counts, { status: counts.failed ? 503 : 200, headers });
  } catch {
    return Response.json({ error: "Schedule unavailable" }, { status: 503, headers });
  }
}
