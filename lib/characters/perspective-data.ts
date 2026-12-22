import type { supabaseServer } from "../supabase/server";
import type { Target } from "./concerns";
import type { Perspective, PerspectiveDesk } from "./perspectives";

type Db = Awaited<ReturnType<typeof supabaseServer>>;

// A missing migration or incomplete history must not break the existing room
// or let an old reading win. Always use the signed-in client's director RLS.
export async function readPerspectives(db: Db, project: string, day: number, character?: string) {
  const rows: Perspective[] = [];
  for (;;) {
    const q = db
      .from("character_perspectives")
      .select(
        "id,project_id,character_id,source_id,partner_id,seq,day,previous_id,interpretation,expectation,use_in_room,withdrawn_at,withdrawal_reason",
      )
      .eq("project_id", project)
      .lte("day", day);
    const result = await (character ? q.eq("character_id", character) : q)
      .order("seq")
      .range(rows.length, rows.length + 499);
    // A held migration hides the editor. A failed or incomplete read must
    // still warn the director, and must never substitute a partial history.
    if (!rows.length && result.error && ["42P01", "PGRST205"].includes(result.error.code))
      return undefined;
    if (result.error || !result.data) throw Error("Perspective history unavailable");
    rows.push(...result.data);
    if (result.data.length < 500) return rows;
  }
}

export async function perspectiveDesk(db: Db, target: Target, day: number): Promise<PerspectiveDesk | null | undefined> {
  try {
    const [rows, cast] = await Promise.all([
      readPerspectives(db, target.project, day, target.character),
      db
        .from("entities")
        .select("id,name")
        .eq("project_id", target.project)
        .eq("kind", "character")
        .neq("id", target.character)
        .is("archived_at", null)
        .neq("status", "archived")
        .order("name"),
    ]);
    if (rows === undefined) return undefined;
    if (cast.error || !cast.data || cast.data.length >= 1000) return null;
    return { rows, partners: cast.data };
  } catch {
    return null;
  }
}
