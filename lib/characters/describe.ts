// What a writing call is told about who a character is: her short summary AND her longer
// notes (where the real background usually lives: profession, history, temperament). Pure.
export function characterDescription(content: Record<string, unknown> | null | undefined, max = 3000): string {
  const c = content ?? {};
  const parts = [c.summary, c.description, c.notes].map((x) => (typeof x === "string" ? x.replace(/\r/g, "").trim() : "")).filter(Boolean);
  const seen = new Set<string>();
  const out = parts.filter((p) => (seen.has(p) ? false : (seen.add(p), true))).join("\n\n");
  return out.length > max ? `${out.slice(0, max - 1)}…` : out;
}
