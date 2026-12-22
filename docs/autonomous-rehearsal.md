# A character who learns the wrong lesson

**Design for review.** No automatic day closing, learning, new feed, release or publishing permission follows from this document. Today the 30-day rehearsal is temporary and deterministic. The next experiment should prove one scene worth filming before we build more infrastructure.

See the [learning roadmap](intelligence-scope.md#learning-roadmap) for the current experiment and the cast transfer test that follows it.

## The one-minute test

Start from a frozen, authorized opening. Run one primary world for 30 days without asking the director to score, coach or supply a plot twist. Allow a quiet ending. Select at most five genuinely distinct choices after the run. Keep a trace of the situation before writing dialogue.

A passing episode fits one minute. The audience sees someone act, another person draw a plausible wrong conclusion, and that inference change a later decision with a visible cost. The setup and turn must come from a recorded run without a prescribed ending. A withheld fact must have an owner and a route by which the audience could see it. If the film would need a narrator to explain a score, keep looking.

For a negative control, replay the same evidence and random draws with learning disabled. Show exactly what the character would have done differently. If the same choice opens both ways, it may still be a good scene, but we have no evidence that learning created it.

## Three histories

| History | Owner and contents | Correction |
| --- | --- | --- |
| External record | Studio records source, version, publication and retrieval times, and who could encounter it. A report remains a claim. | Append a correction when it becomes available. Keep the source version that informed an earlier choice. |
| Simulation | Studio would append observations, interpretations, forecasts, actions and consequences by story day and path. Distinguish the simulated event from each person's account of it. | Mark a superseding version. Replay descendants from the last unaffected checkpoint. |
| Story and audience | The director selects a path, chooses scenes and controls publication. Record exactly what each released cut disclosed and when. | Unreleased material can change. A published cut remains available as the continuity record. |

There is one advancing timeline. Rehearsals are disposable comparisons. Only an explicit **Develop this path** freezes a parent checkpoint and creates a working copy. Nothing in a discarded run teaches the continuing cast. Selecting a path and publishing it are separate decisions. Ignoring a choice would let the primary world continue. The existing production permissions and day-close checks stay in place until separately approved.

## The smallest learning experiment

1. **Observe.** Reuse the story clock, personal snapshot, conversation witnesses and dated corrections. Deduplicate a syndicated story before appraisal. A market move can change a person's uncertainty. It cannot verify a headline.
2. **Predict.** Before acting, record the person's current goal, private belief, forecast about the other person's next visible move and what would count as progress. Keep the observer’s model of the partner separate from the partner’s actual aims.
3. **Act.** Try one situation first, a safety finding under deadline pressure. Reuse the existing goals. Limit actions to those the person can plausibly take, such as checking privately, confronting a colleague, escalating to a supervisor or withholding a finding. Require a recipient for disclosure and a known fact to withhold. Doing nothing remains possible.
4. **Observe consequences.** Give the world a stable outcome independent of the actor's wishes. Record who witnessed what and when. A missed reply, a delay or a private reaction that nobody saw must not become proof of success or failure. Only a consequence the actor encounters and attributes to an action can update that person's preferences.
5. **Learn.** Keep one inspectable value per character, situation and feasible action. Start with authored priorities as a fixed prior. Derive weights from existing goals and commitments without a new questionnaire. If they conflict or are too vague, retain the prior and show the uncertainty in the trace. Core commitments, identity, past facts and other people's memories cannot be rewritten by this update.

For a first offline trial, score only perceived progress toward that person's goals, including costs to commitments they actually hold. Never reward drama, attention, approval clicks, surprise, or Instagram metrics. Record the component scores and the supporting observation. Use a bounded update to an action preference, with no neural training.

```
reward = clamp(weighted perceived progress, -1, 1)
delta  = clamp(0.10 × confidence × (reward − old value), -0.05, 0.05)
value  = clamp(old value + delta, -1, 1)
```

These numbers are test settings. Confidence runs from zero to one. Keep a five percent exploration budget spread across feasible actions, sampled with a recorded seed. No exploration can bypass access, identity or story-day constraints. Update once per distinct attributed outcome and cap total daily movement per preference at 0.05. A later correction can teach a second lesson only when it reaches that person. Log delayed credit against the originating decision. Unclear attribution yields no update.

**Before judging a consequence**, preserve the [30-day sensitivity report](learning-pilot.md#can-a-choice-change-in-30-days) for the original preferences and dated opportunities. Generate the action witness log independently of the outcomes. Exclusions need private reasons. A person can misread the timing of an observed event. Limit that inference to tentative confidence and check plausibility after replay. Keep the actual cause hidden until evaluation. Do not specify a desired lesson, winner, ending or number of dramatic turns.

## Checks before a live pilot

- Rebuild from the same checkpoint, ordered source versions, policy version and per-person random draws. Retries must not award duplicate credit or advance a day twice. Pause a partial run and resume from its last complete step.
- Replay with and without the disputed observation. No private information should cross to a partner. The observer's policy should remain unchanged when the consequence stays hidden.
- Reuse the frozen situations monthly. Flag overuse of one tactic across varied situations, rapid swings, unsupported changes and loss of individual differences. Inspect the traces before adjusting the policy. More variety alone earns no reward.
- Let the director see the action and two concrete alternatives first. Put evidence and the reason for a changed habit behind **Why?**. Default to **Let it develop**. A source outage belongs with production.
- Seek separate approval for persistence and any unattended run. Consider learned neural policies only after months of usable outcomes and a demonstrable improvement over this interpretable baseline on held-out situations.
