// roomBrief and playFocus supply the speaker’s dated, numbered sources.
// Use only the labels of sources actually cited for this line. Never quote
// the source itself, or guess at a motivation from a partner’s private brief.
export function citesPriority(support: readonly string[]): boolean {
  return support.some(
    (source) =>
      /^(?:Commitment \(\d+\) — |Day \d+ · Stake — )/.test(source) ||
      /^Play this as your private priority, without stating it outright\. (?:Prevent this future\. |This future is hypothetical\. )?(?:Commitment · day |Private wording · day |Possible future · desirability )/.test(
        source,
      ),
  );
}

// Only the visible performance belongs in this choice. The full line is immediately above it.
export function takeQuestion(speaker: string, line: string, listener?: string) {
  const text = line
    .trim()
    .replace(/\s+/g, " ")
    .replace(/^(?:"(.*)"|“(.*)”)$/, "$1$2");
  const asking = /[?？]$/.test(text);
  // An excerpt from the beginning of a long speech may omit the actual question.
  const words = asking && Array.from(text).length > 60 ? undefined : text.match(/^.{1,60}(?= |$)/u)?.[0];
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
