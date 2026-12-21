// The same append-only preview runs in the desk and again against the saved text.
import { classify } from "./screenplay";

type Result = { ok: true; body: string; heading: string } | { ok: false; error: string };

export function appendEpisode(previous: string, raw: string): Result {
  const bad = (error: string): Result => ({ ok: false, error });
  const limit = "The combined script exceeds 400,000 characters. Shorten this episode before saving.";
  if (raw.length > 400_000) return bad(limit);
  const input = raw.replace(/\r\n?/g, "\n").trim();
  const script = /^```(?:fountain|text)?[ \t]*\n([\s\S]+)\n```$/i.exec(input)?.[1].trim() ?? input;
  const heading = script.split("\n", 1)[0];
  const number = Number(/^#[ \t]+EPISODE[ \t]+(\d{1,3})[ \t]+[—–-][ \t]+\S/i.exec(heading)?.[1]);
  if (!number) return bad("Start with # EPISODE 04 — TITLE, using your episode number and title.");
  if (/```|"shots"\s*:|\u0000|[\uD800-\uDFFF]/u.test(script) ||
      /^[ \t]*(?:#+[ \t]*)?EPISODE[ \t]+\d/im.test(script.slice(heading.length))) {
    return bad("Paste just one Fountain episode. Keep the shot list and other blocks separate.");
  }
  for (const h of previous.matchAll(/^[ \t]*#+[ \t]*EPISODE[ \t]+(\d+)\b/gim)) {
    if (Number(h[1]) === number) return bad("That episode number is already in the script. Check the latest revision.");
  }
  const body = previous ? previous + "\n\n" + script : script;
  if (body.length > 400_000) return bad(limit);
  if (!classify(script).some(e => e.type === "scene")) return bad("Include a scene heading such as INT. OFFICE - DAY on its own line between blank lines.");
  return { ok: true, body, heading };
}
