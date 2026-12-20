"use server";

import { supabaseServer } from "@/lib/supabase/server";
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
    }
  | { action: "withdraw"; entry: string; reason: string };

function validText(text: string, limit: number) {
  return typeof text === "string" && !!text.trim() && text.length <= limit;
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
