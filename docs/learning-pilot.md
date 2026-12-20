# Rehearsal intelligence pilot

## What a director can try

In a character’s **Concerns**, open **How they remember this**. The first suggestion is written by rules and costs nothing. **Draft in their voice** uses one film-budgeted model call. The result opens for editing. Check which dated source informed it. Keep, revise, or leave the thought alone. It stays private unless the director explicitly saves and opts into room use.

Studio first looks for active commitments, favoring the one connected to this stake. If none exist it can cite a linked stake, then the concern’s own settlement condition. These are labeled separately. A missing speaking style or supporting source leaves the original draft available. Only an unambiguous, dated relationship from the observer’s side can support a forecast. The model may abstain. It never receives the partner’s profile. An edit to the evidence invalidates a generated suggestion on save. A small race remains between the final read and write.

In **30-day rehearsal**, open the day-by-day view and choose a person. Expand **Did the rules miss a story?** Each optional comparison sends up to eight headline and concern pairs for the same reader on the same encounter day. This includes misses. The signed-in server rebuilds personal eligibility, versions and cutoffs. The answer must match the numbered pairs in order. A lead or a request for corroboration needs a literal quote from that headline and a question. Check these suggestions against the original wording. A valid quote cannot establish that the inferred connection is right.

Relevance is in comparison mode. The existing rehearsal still chooses attention and scenes from the rules. Closing the page discards unsaved comparisons. The comparison view is for evaluation and does not create a daily task. No automatic subscription, background judgments, automatic scoring or changes to the movie follow from either feature.

## Costs and privacy

Both calls use Studio's existing low-cost text model. An explicit request requires signed-in director access, the current open day and the film’s budget check. A call sends the selected private material to the configured provider. The service role records the numeric usage, task type and outcome through the existing billing function. The billing log contains no prompts or generated text. A failed response with usage is billable. SDK retries are disabled. If the receipt cannot be confirmed, check the ledger before requesting a new call. The budget preflight is not an atomic reservation across concurrent requests.

## Learning from a private observation

The learning code is an offline test harness with a server-only adapter. It does not run as part of the live world or on opening rehearsal. No new database table stores lessons. The real cast experiment is pending.

1. Freeze the policy version, random seed, one path, feasible actions, dated observations, weighted objectives and decisions before examining outcomes. Only use existing priorities. Omit a decision from learning if the evidence cannot support weights or feasible actions.
2. Build a dated witness log at execution time, independently of later outcomes. For each receipt, offer every action by that actor with a matching witness record for that actor on or after the action and strictly before that person's first receipt of this outcome version. A syndicated copy cannot credit a later action. A correction gets its own version. Same-day order is unknown. Sort by day and ID. Reject old inclusion lists. An optional exclusion needs an eligible decision and a reason. Store vetoes in the private replay, even if all choices were excluded. The judge sees only this person's observation, numbered actions, relevant known fact and dated goal descriptions. Changing a partner's account, a future correction or the hidden cause must leave the request identical.
3. Ask what the observer might believe, with an exact excerpt from the receipt and one classification per goal. A character can mistake coincidence for cause. Record a timing-based interpretation separately and limit it to tentative confidence (0.25). An unclear cause leaves a visible trace with zero update. Reject unsupported quotes or invalid choices. Score a matched cause, a plausible mistake, an unsupported reading and abstention separately in evaluation. Keep the true cause out of both the request and reward.
4. Code maps perceived setback, cost, unknown, gain and achieved to −1, −0.5, 0, 0.5 and 1. Confidence bands are 0, 0.25, 0.5 and 0.8. These are pilot assumptions. Code computes the weighted mean. A neutral result leaves the preference alone. Otherwise move ten percent of the confidence-weighted gap toward the reward, with an absolute daily movement budget of 0.05 per action and situation. Reversals consume that budget too. Only an actual preference change spends the observer's one credit for that outcome. A neutral reading, exhausted daily budget or unchanged value leaves a later receipt eligible. A correction needs its own dated receipt.
5. Capture the exact inputs, output, version and updates as a private in-memory record. Replay checks the frozen opening and uses the recorded response. Replaying makes no provider call. Keep any retained experiment data out of shared run logs and version control.
6. Compare the next feasible move with learning on and off. Both arms use the same five percent exploration draw per decision and a separate seeded ranking to settle ties. Removing an unchosen option cannot reorder the others. An outcome can affect decisions from the following day. Concealment requires a fact known by then. Direct confrontation or escalation needs an available recipient. No simulated answer is inserted as evidence about itself.

## Can a choice change in 30 days?

The repository contains no frozen action preferences or outcome calendar for Johnny and Armand. The 447 person/headline pairs count exposure. They cannot supply either input. Keep the cast comparison pending until those inputs exist. Do not assign values to make a particular action win.

Use the offline command on a private JSON plan outside version control. Supply `firstDay`, both actor IDs in `actors` and the frozen `opening` described by `Opening` in `lib/rehearsal/attribution.ts`. Include every scheduled choice as a probe, the witness log and a policy per person and situation. Waiting defaults to zero when omitted from a supplied policy. A missing policy, witness log or probe blocks the report. A recorded empty witness log yields zero opportunities. The command prints a fingerprint of the opening and a private table. It has no provider, browser or database connection.

```sh
node --import tsx scripts/learning-preflight.ts < /private/path/plan.json
```

For each feasible action, isolate a perceived setback to the leader or a gain for one alternative. A person can see an event accurately and misunderstand its cause. For example, a technician sees their access restored after filing a request and credits the request, even though a scheduled repair restored access. Hold perceived progress constant when comparing confidence. The first three columns test the same magnitude. The last is a separate upper bound for the chosen action.

| Hypothesis | Absolute progress | Confidence |
| --- | ---: | ---: |
| Timing alone | 0.5 | 0.25 |
| Misreading an observed event, plausible | 0.5 | 0.50 |
| Misreading an observed event, strong | 0.5 | 0.80 |
| Full achievement or setback, strong | 1 | 0.80 |

The observer never gets a hint about the hidden cause. An accurate reading with identical confidence and progress has exactly the same effect. Label a mistake after replay by checking the independent account of what happened. Unknown causes stay unclassified. These hypotheses measure how much an interpretation could move a choice, not how often a person will make that mistake.

- **Each cell** gives the number of distinct receipts needed at one per day, followed by the action on the supplied calendar. The count uses the actual update curve and seeded tie decision. “Never” means the preference stops moving before the choice changes under this assumption.
- **Distinct** counts eligible outcome versions before this probe. They are opportunities, with no guarantee of attribution.
- **Off** gives the action without learning. Compare it with the action after the slash. The scorer applies the hypothetical reading to every eligible receipt for this action on its scheduled date, accounting for duplicate credit, caps and exploration. Two receipts on the same date may be insufficient even when the count looks high enough.

In the anonymous test with verify at 0.25, conceal at 0.18 and wait at zero, moving conceal past verify takes 10 timing-only gains, 5 plausible observed gains or 3 strong observed gains. The full achievement control takes 2. A separate test starts verify at 0.26. Two full gains for conceal on the same day stop at 0.23, while the same gains on separate days reach 0.28. These examples test the math only.

A negative sensitivity result concerns the tested single-action scenarios. Different combinations of gains and setbacks may still change a choice. Preserve the report before judging any real consequences. Keep the actors, policy, world history, seed and success criteria fixed even if the first result is quiet.

## Decision before the first real experiment

Any future server caller must reconstruct the opening from authorized history using an opaque run ID. Never accept a browser-supplied opening. Freeze the trial before looking at results. Use the same 30-day opening for both arms. Record an unchanged choice as a negative result even if a preference moved. Inspect any difference against the action, who saw the consequence, what they believed, and what they could have done. Remove the disputed observation once and check whether the effect disappears. Keep any world-level explanation separate until evaluating the result.

For a creative pass, the trace must show an action, a believable mistaken inference, a changed later choice attributable to that experience and a visible human cost. The incident must support a one-minute scene without inventing an outcome to make the experiment pass. Never reward drama, a director click or audience metrics. An effect on a synthetic example only tests the mechanics.

Before enabling AI decisions, have two readers label unseen material independently. Compare lead, investigate and quiet against the original rules. Include the six-reader monitoring case, the 30 challenging lookalikes, a blind sample of new reports and at least one quiet day. Test voice differences against the same premise with the speaker identities hidden. Do not train or adjust on that holdout.
