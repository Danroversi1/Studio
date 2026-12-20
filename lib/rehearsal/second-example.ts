import type { Actor, Run, Step } from "./types";

// Only an actual send can offer another example. execute() permits a share
// or challenge only for a usable result. Bind each to its own dated report
// and private lab receipt, without interpreting anyone's prose.
export function secondExample(
  path: Run,
  step: Step,
  person: Actor,
  recipient: string,
  concern: string,
): string | undefined {
  if (
    step.actor !== person.id ||
    !recipient ||
    recipient === person.id ||
    !person.concerns.some((c) => c.id === concern) ||
    step.dispatch?.inReplyTo
  )
    return;
  const earlier = path.steps.filter((s) => s.actor === person.id && s.day < step.day);
  const sent = (s: Step) =>
    s.dispatch?.recipient === recipient && (s.dispatch.kind === "share" || s.dispatch.kind === "challenge");

  function report(send: Step) {
    if (!sent(send)) return;
    const request = send.dispatch!.request;
    const source = earlier.find(
      (s) =>
        s.cue?.type === "Report" &&
        s.cue.angle &&
        s.cue.id.trim() &&
        s.cue.concern === concern &&
        JSON.stringify(["request", person.id, s.day, s.cue.id]) === request,
    );
    if (
      source &&
      earlier.some(
        (s) => s.day > source.day && s.day < send.day && s.labReplies?.some((r) => r.request === request),
      )
    )
      return source.cue!.id;
  }

  const current = report(step);
  if (!current || earlier.some((s) => sent(s) && s.dispatch!.request === step.dispatch!.request)) return;
  const candidates = new Set<string>();
  for (const prior of earlier) {
    const version = report(prior);
    if (!version || version === current) continue;
    const request = prior.dispatch!.request;
    const asked = earlier.some((s) =>
      s.feedback?.some(
        (f) => f.request === request && f.from === recipient && f.sent > prior.day && f.sent < s.day,
      ),
    );
    // The sender knows they offered an example, even if the message was
    // lost. They do not get to consult the recipient's inbox.
    if (asked && !earlier.some((s) => sent(s) && s.dispatch!.inReplyTo === request)) candidates.add(request);
  }
  if (candidates.size === 1) return [...candidates][0];
}
