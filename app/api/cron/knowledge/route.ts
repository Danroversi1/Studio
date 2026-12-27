// Scheduled daily refresh (Vercel Cron, once a day at 09:17 UTC; see vercel.json). Runs
// whether or not anyone has Studio open. First society's mood (shared survey data), then the feeds that are due (one fetch per address,
// shared by every film), then each film's characters' media bubbles, then every film's Ticker board. Model-free, and it never
// creates or changes dialogue, events, feelings or story time. When CRON_SECRET is set in
// Vercel, only Vercel's scheduler (which sends it as a Bearer token) can call it.
import { NextResponse } from "next/server";
import { refreshDue, type FetchCache } from "@/lib/knowledge/refresh";
import { refreshBubbles, scheduledBubbleFilms } from "@/lib/bubbles/run";
import { refreshSociety } from "@/lib/society/refresh";
import { refreshTicker } from "@/lib/ticker/refresh";

export const maxDuration = 240;
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const started = Date.now();
  const cache: FetchCache = new Map();
  // Society's mood (public US/EU surveys and poll reports): one shared fetch for every film.
  const society = await refreshSociety().catch((e) => ({ error: e instanceof Error ? e.message : "failed" }));
  const feeds = await refreshDue({ limit: 300, budgetMs: 110_000, cache, concurrency: 6 });
  // If the list can't be read, say so in the log and the response, and still refresh the Ticker.
  let bubblesError: string | null = null;
  const films = await scheduledBubbleFilms(12).catch((e) => {
    bubblesError = e instanceof Error ? e.message : "failed";
    console.error("Character bubbles were not refreshed.", bubblesError);
    return [] as string[];
  });
  const bubbles: { film: string; ok: boolean; skipped?: boolean; selected?: number; error?: string }[] = [];
  for (const film of films) {
    if (Date.now() - started > 200_000) break;
    const r = await refreshBubbles({ projectId: film, trigger: "scheduled", cache, budgetMs: 25_000 });
    bubbles.push({ film, ok: r.ok, skipped: r.skipped, selected: r.selected, error: r.error });
  }
  // The Ticker: every film's board of numbers (market odds, AI and tech signals). Model-free.
  const ticker = await refreshTicker({ limit: 200, budgetMs: Math.max(5_000, 225_000 - (Date.now() - started)) }).catch((e) => ({ error: e instanceof Error ? e.message : "failed" }));
  return NextResponse.json({ society, feeds, bubbles, bubblesError, ticker, fetched: cache.size }, { headers: { "Cache-Control": "no-store" } });
}
