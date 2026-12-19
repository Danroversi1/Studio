// Only the visible performance belongs in this choice. The full line is immediately above it.
export function takeQuestion(speaker: string, line: string, listener?: string) {
  const text = line
    .trim()
    .replace(/\s+/g, " ")
    .replace(/^(?:"(.*)"|“(.*)”)$/, "$1$2");
  const asking = /[?？]$/.test(text);
  const words = text.match(/^.{1,60}(?= |$)/u)?.[0];
  const quote = words ? "“" + words + (words === text ? "”" : "…”") : asking ? "this question" : "this line";
  if (listener) {
    const cue = words ? speaker + "’s " + quote : quote + " from " + speaker;
    return asking
      ? `Should ${listener} answer ${cue} directly or turn the question back?`
      : `Should ${listener} let ${cue} pass or press for more?`;
  }
  return asking
    ? `Does ${speaker} want an answer to ${quote} or a reaction?`
    : `Should ${speaker} play ${quote} straight or let doubt creep in?`;
}
