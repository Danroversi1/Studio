"use server";

import { supabaseServer } from "@/lib/supabase/server";
import { privateJudgment } from "@/lib/ai/private-judgment";
import { voiceContext, voicedReading, voiceSchema, voiceSystem } from "@/lib/characters/voiced-reading";
import type { Target } from "@/lib/characters/concerns";
import { openConcerns } from "./concern-actions";
import { checkedDraft, type Draft } from "@/lib/characters/perspective-drafts";
import { expectations } from "@/lib/characters/perspectives";

type Change =
  | { action: "keep"; draft: Draft }
  | {
      action: "record";
      source: string;
      previous: string | null;
      interpretation: string;
      partner: string | null;
      expectation: string | null;
      share: boolean;
      voiced?: { draft: Draft; stamp: string };
    }
  | { action: "withdraw"; entry: string; reason: string };

function validText(text: string, limit: number) {
  return typeof text === "string" && !!text.trim() && text.length <= limit;
}

// Never accept profile, priority, partner or concern text from the client.
async function readVoice(target: Target, day: number, selected: Draft) {
  const desk = await openConcerns(target);
  const draft = checkedDraft(desk.perspectives?.drafts ?? [], selected);
  if (desk.day !== day || !draft) throw Error("Stale");
  const { project, character } = target,
    db = await supabaseServer();
  const [person, profile, beats, view] = await Promise.all([
    db
      .from("entities")
      .select("name")
      .eq("project_id", project)
      .eq("id", character)
      .eq("kind", "character")
      .is("archived_at", null)
      .neq("status", "archived")
      .single(),
    db
      .from("character_profiles")
      .select("confirmed")
      .eq("project_id", project)
      .eq("entity_id", character)
      .maybeSingle(),
    db
      .from("character_beats")
      .select("id,day,kind,body,parent_id,details,withdrawn_at")
      .eq("project_id", project)
      .eq("character_id", character)
      .is("withdrawn_at", null)
      .lte("day", day)
      .in("kind", ["Expression", "Commitment", "Transformation", "Stake"])
      .order("day")
      .order("seq"),
    draft.partner
      ? db
          .from("relationship_arcs")
          .select("id,day,speaker,partner,trust,respect,affection,resentment")
          .eq("project_id", project)
          .eq("speaker", character)
          .eq("partner", draft.partner)
          .lte("day", day)
          .order("day", { ascending: false })
          .order("seq", { ascending: false })
          .limit(1)
          .single()
      : null,
  ]);
  if (!person.data || profile.error || !beats.data || beats.data.length >= 1000 || view?.error)
    throw Error("Unavailable");
  return voiceContext({
    target,
    day,
    desk,
    selected: draft,
    name: person.data.name,
    profile: profile.data?.confirmed ?? {},
    beats: beats.data,
    view: view?.data,
  });
}

const changed = "This reading is out of date or unavailable. Reload concerns to check the sources.";
export async function draftInVoice(target: Target, day: number, draft: Draft) {
  let context;
  try {
    context = await readVoice(target, day, draft);
  } catch {
    return { error: changed } as const;
  }
  if (!context)
    return {
      error:
        "This needs a voice or approved expression and a commitment, linked stake or settlement condition. The original draft is still available. No AI call was made.",
    } as const;
  try {
    const revision = await privateJudgment({
      project: target.project,
      day,
      purpose: "voice",
      system: voiceSystem,
      schema: voiceSchema,
      input: context.input,
      maxTokens: 450,
      parse: (raw) => voicedReading(raw, context),
    });
    return { revision } as const;
  } catch {
    return {
      error:
        "Studio couldn’t draft this reading. Check the film’s AI budget and setup. The original draft is still available.",
    } as const;
  }
}

// These RPCs check director access, the open day, source ownership and latest revision under lock.
export async function savePerspective({ project, character }: Target, day: number, change: Change) {
  const db = await supabaseServer();
  const scope = { p_project: project, p_character: character, p_day: day };
  if (change.action === "keep") {
    const fresh = await openConcerns({ project, character });
    if (fresh.day !== day) return "The story day changed. Reload concerns.";
    const draft = checkedDraft(fresh.perspectives?.drafts ?? [], change.draft);
    if (!draft) return "The draft changed. Reload concerns before keeping this reading.";
    change = { ...draft, action: "record", previous: null, share: false };
  }
  if (change.action === "record") {
    if (!validText(change.interpretation, 500)) return "Write an interpretation in 500 characters or fewer.";
    if (
      change.partner === null
        ? change.expectation !== null
        : !change.partner || !expectations.some((option) => option === change.expectation)
    )
      return "Choose a character and one of the listed actions, or leave both blank.";
    if (change.voiced) {
      const { draft, stamp } = change.voiced;
      if (draft?.source !== change.source || change.previous !== null) return changed;
      const current = await readVoice({ project, character }, day, draft).catch(() => null);
      if (!current || current.stamp !== stamp) return changed;
    }
  } else if (change.action !== "withdraw" || !validText(change.reason, 500)) {
    return "Give a reason for the correction in 500 characters or fewer.";
  }
  const { error } =
    change.action === "withdraw"
      ? await db.rpc("perspective_withdraw", { ...scope, p_entry: change.entry, p_reason: change.reason })
      : await db.rpc("perspective_record", {
          ...scope,
          p_source: change.source,
          p_previous: change.previous,
          p_interpretation: change.interpretation,
          p_partner: change.partner,
          p_expectation: change.expectation,
          p_use_in_room: change.share === true,
        });
  if (!error) return null;
  if (error.code === "42501" || error.code === "PT404") return "Director access is required.";
  if (error.code === "PGRST202" || error.code === "42883") return "Perspectives need the database update.";
  if (error.message === "Day changed") return "The story day changed. Reload concerns.";
  if (error.message === "Perspective changed" || error.code === "23505")
    return "This interpretation changed. Reload concerns to see the latest version.";
  if (["Partner unavailable", "Source unavailable", "Character unavailable"].includes(error.message))
    return "The character or source is no longer available. Reload concerns.";
  return "Couldn’t confirm this change. Reload concerns and check the history before trying again.";
}
