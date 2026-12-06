// Audiences for posts: who a post is for. Claude edits each news carousel for the selected
// audience and writes the brief OpenAI follows for the final version. Pure (unit-tested).
//
// An audience profile is the team's guidance about readers. It is never a source of facts
// for the post: figures in a profile (survey results, census numbers) shape what to explain
// and how, but they don't appear in the carousel unless the story's own sources contain them.
export const AUDIENCE_NAME_MAX = 80;
export const AUDIENCE_PROFILE_MAX = 6000;

export interface Audience { id: string; name: string; profile: string; updated_at?: string }

export function cleanAudience(name: string, profile: string): { name: string; profile: string } | null {
  const n = name.replace(/\s+/g, " ").trim().slice(0, AUDIENCE_NAME_MAX);
  const p = profile.replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim().slice(0, AUDIENCE_PROFILE_MAX);
  return n.length >= 2 && p.length >= 20 ? { name: n, profile: p } : null;
}

/** What the editor is told about the audience (or that there is none). */
export function audienceBlock(a: Pick<Audience, "name" | "profile"> | null): string {
  if (!a) return `AUDIENCE: none selected. Edit for a curious general reader on Instagram who doesn't follow the topic closely.`;
  return `AUDIENCE: "${a.name}". The team's profile of these readers is inside <audience>. Edit for them: what would make them stop scrolling, what they already picture and what they don't, which consequences they can see in their own lives, what they need explained and in what words, what would talk down to them or lose them. The profile's figures and claims are guidance about the readers, NOT facts for the post: don't put them in the carousel unless the story's own sources contain them, and don't assume a reader's politics, fears or knowledge from where they live.`;
}

/** First audience is the default selection. */
export const defaultAudienceId = (list: Audience[]) => list[0]?.id ?? "";
