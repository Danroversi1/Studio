# Do learned choices help the character?

This offline experiment uses the [original learning benchmark](learning-benchmark.md), its ten frozen 30-day worlds, both relationships and all three booking deadlines. It costs $0. The deterministic judge uses authored ratings. There is no model adapter, live setting, database access or scheduled task.

```sh
npm run benchmark:learning
npm run benchmark:goals
npm run --silent benchmark:goals -- --json
```

The first command runs the original policy. The other two run the goal experiment. Exit 0 requires seven strict passes. Exit 1 means the experiment ran and fell short. Exit 2 means the comparison could not be evaluated. All ten inputs must match the original fingerprint. For every seed we also require the full learning-off path to match the original learning-off path.

## Result

**0/10 under both the original and strict criteria.** Five choices improved an intermediate goal. All broke ties and none caused a later evening change. The fictional actors share the same opening, so a repeated early event is one mechanism across ten calendars.

| Observation | What the director can conclude |
| --- | --- |
| Seeds 1, 2, 7, 8 and 10 | A usable comparison led Noor to send it on day 9 instead of waiting. Ari put work on hold to check it on day 12 and logged that on day 13. Both replays removed this progress. The verdict remains unknown. |
| Seed 6 | A capacity refusal earned zero credit. Noor kept the private check. The earlier penalty for the lab's lack of capacity disappeared. |
| All ten calendars | On day 1 Lou asked to postpone. Ari's next choice between work and asking for a date was tied at 70 each on day 4. The deferral lowered the score for asking again by 8.75. The work priority won and Lou's first concrete offer of time came on day 10 instead of day 4. Both replays restored day 4. This is a cost to Ari and a separately scored initiative. |
| Seed 9 | Home scenes also differed on days 15 and 24. No qualifying exchange explained those changes. |
| 14 silence penalties | The reader had already set work aside by the day the sender noticed silence. None of these penalties independently reversed a later exchange. They are possible misreadings. The reader's activity stays private. |

In seed 1 Noor asks on day 13 if the check is still possible. Ari has already started. The evidence supports the misunderstanding. Removing the penalty did not establish that it caused the reminder.

## Why seven is out of reach here

Consider a control decision with a unique leader. To reverse it, the action that wins with learning must close the original gap and lead outright. The sum of all absolute adjustments across that actor's concern is at most 0.40, including adjustments in opposite directions. Closing a gap of exactly 0.40 could at best create a tie. The same bound applies to the matched context because both arms use the same temporary costs.

The script scans **all control opportunities** before matching them to the learning arm. Only seed 9 has eligible positive gaps below 0.40, all with a raw lead of 0.25. The other nine calendars offer ties or leads outside the budget. Even perfect credit assignment could qualify at most one seed on this exchange surface. A separate unit probe demonstrates a real earned +0.14 changing a 0.10 gap. This probe cannot enter either score.

Keep this baseline and its deadlines. A useful additional test would freeze a separate sample of competing choices with small, naturally observed leads before inspecting their rewards. Report coverage alongside outcomes and keep that sample separate from this score.

## How credit works

The [recorded judge](../lib/rehearsal/goal-judge.ts) maps each known settlement condition to an aim. It receives only the aim, the action family and the consequence visible to the actor. Unknown aims and unsupported combinations abstain. A new prior, guaranteed answer, fictional discovery or model inference cannot enter through the judge.

| Performed action | Required evidence |
| --- | --- |
| Request a retest | A delivered usable comparison. Capacity refusals and incomplete comparisons carry no reward. |
| Share or challenge | A linked request for another example or the existing unanswered-message alert. Silence has confidence 0.25. |
| Audit or put work on hold | A dated personal check receipt. Checking one's own work cannot supply somebody else's advice. |
| Wait, withhold or continue | An independently delivered copy of the exact edition. Simply waiting another day earns nothing. |
| Ask for another example | A linked silence alert can register delay. An actual second example is evaluated separately. |
| Ask a research or home question | The initiating actor sees a deferral, a proposed test or an offered time. The ordinary scene branch supplies this signal. Only later days can use the lesson. |

The ten worlds have no eligible independent rediscovery and no executed challenges. The rating table covers those cases in unit tests. The JSON lists dispatches and answers without receipts under `uncovered`. Follow-ups remain eligible decisions but cannot generate their own invented feedback.

The award is half the product of signed progress, confidence and the concern's intensity at action time divided by 100. A linked commitment adds half the remaining distance to weight 1 for an active concern. This is a modeling assumption exercised in a separate test. None of these ten worlds contains a commitment. Private commitment text never enters the rating.

Movement is limited to 0.25 per receipt and 0.40 total absolute movement per actor and concern over 30 days. Reversals spend the same allowance. A duplicate observation fails the audit. The log records the source, decision and observation IDs, dates, weight, judgment, reason and amount. A nonzero award can be clipped by the action's value bounds or have no later opportunity to apply. The 113 awards split across Ari (40), Lou (37), Noor (16) and Zed (20). Zed has only one concern here, so the new ratings cannot change Zed's priority.

Exchange feedback stays on its route. A failed outside request cannot penalize a private audit. A usable lab result can reinforce verification on both sender routes. A research or home answer affects only the next competition to initiate the same concern with the same partner. The adjustment is converted to the existing 100-point scale. A linked director event keeps priority, and a hold or stress stop still takes precedence. The role, partner, approved moves and underlying concern intensity remain unchanged.

## Reading the score

**Matched** counts comparable performed decisions. **Traced** requires two replays. First withhold preferences at just that choice. Then withhold a single earlier credit and preserve its evidence and preceding acts. Both must restore the control action. **Gap** also requires unique leaders before and after learning, both before and after applying temporary costs.

**ΔHome** counts all dates with a visible difference. **Linked** requires a later date that both replays restore. The original test needs a traced action with a linked evening. The strict test additionally requires the same action to reverse a real gap. Each seed counts once. A changed priority or same-day evening cannot satisfy either exchange test. The [separate initiative score](emergence-reachability.md) requires both replays to restore a changed priority and a visible meeting.

**Wrong** counts traces linked to a different request. **Risk** flags traces based on weak evidence or a capacity penalty transferred to a private check. **Goal** comes from a [separate evaluator](../lib/rehearsal/goal-outcomes.ts) after all four runs. It checks a reader's linked action and receipt or a requested second example actually received. Both replays must restore the control evidence. It reports helped, hurt, unchanged or unknown. A dash means no traced decision. This is evidence of intermediate progress. Neither an offered time nor a check proves that the underlying goal was fulfilled.
