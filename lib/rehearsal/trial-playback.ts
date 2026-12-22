// View-only local export. None of these fields may enter a rehearsal or an AI request.
export const MAX_PLAYBACK_BYTES = 2 * 1024 * 1024;
export type PlaybackLine = { actor: string; day: number; title: string; text: string; reason?: string };
export type PlaybackStory = {
  kind: "primary" | "control" | "sensitivity" | "illustrative";
  title: string;
  summary: string;
  lines: PlaybackLine[];
};
export type TrialPlayback = {
  format: "studio-playback-v1";
  project?: string;
  title: string;
  days: 30 | 50;
  stories: PlaybackStory[];
  metrics?: { label: string; value: number }[];
};

function requireShape(ok: unknown): asserts ok {
  if (!ok) throw Error("Use a Studio playback file for this film and its current cast.");
}

function fields(value: unknown, keys: string[]): asserts value is Record<string, unknown> {
  requireShape(value && typeof value === "object" && !Array.isArray(value));
  requireShape(Object.keys(value).every(k => keys.includes(k)));
}

function plain(s: unknown, max = 120): string {
  requireShape(typeof s === "string" && s.length <= max && s.trim());
  requireShape(!/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]|<[!/?a-z]/i.test(s));
  return s;
}

function list(v: unknown, max: number): unknown[] {
  requireShape(Array.isArray(v) && v.length > 0 && v.length <= max);
  return v;
}

export function parseTrialPlayback(
  json: string,
  project: string,
  actors: readonly { id: string }[],
): TrialPlayback {
  requireShape(json.length <= MAX_PLAYBACK_BYTES && new TextEncoder().encode(json).length <= MAX_PLAYBACK_BYTES);
  let input: unknown;
  try {
    input = JSON.parse(json);
  } catch {
    // Don't reflect file contents through parser errors.
    throw Error("Choose a valid JSON playback file.");
  }
  fields(input, ["format", "project", "days", "title", "stories", "metrics"]);
  const days = input.days;
  requireShape(input.format === "studio-playback-v1" && project.trim());
  requireShape(days === 30 || days === 50);
  requireShape(input.project === undefined || input.project === project);
  const cast = new Set(actors.map(a => a.id));
  const seen = new Set<string>();
  const stories = list(input.stories, 24).map((s, index): PlaybackStory => {
    fields(s, ["kind", "title", "summary", "lines"]);
    const { kind } = s;
    requireShape(kind === "primary" || kind === "control" || kind === "sensitivity" || kind === "illustrative");
    requireShape((index === 0) === (kind === "primary"));
    let previous = 1;
    const lines = list(s.lines, 500).map((line): PlaybackLine => {
      fields(line, ["actor", "day", "title", "text", "reason"]);
      const actor = plain(line.actor);
      requireShape(cast.has(actor));
      seen.add(actor);
      const day = line.day;
      requireShape(typeof day === "number" && Number.isSafeInteger(day) && day >= previous && day <= days);
      previous = day;
      return {
        actor, day, title: plain(line.title), text: plain(line.text, 800),
        ...(line.reason === undefined ? {} : { reason: plain(line.reason, 800) }),
      };
    });
    return { kind, title: plain(s.title), summary: plain(s.summary, 800), lines };
  });
  // Older archives carry only project-specific cast IDs. Never guess by name.
  requireShape(input.project === project || seen.size >= 2);
  const metrics = input.metrics === undefined ? undefined : list(input.metrics, 24).map(row => {
    fields(row, ["label", "value"]);
    const value = row.value;
    requireShape(typeof value === "number" && Number.isSafeInteger(value) && value >= 0);
    return { label: plain(row.label), value };
  });
  return {
    format: input.format, days, title: plain(input.title), stories,
    ...(input.project === undefined ? {} : { project }),
    ...(metrics ? { metrics } : {}),
  };
}
