# Rehearsal intelligence pilot

## What a director can try

In a character’s **Concerns**, open **How they remember this**. The first suggestion is written by rules and costs nothing. **Draft in their voice** uses one film-budgeted model call. The result opens for editing. Check which dated source informed it. Keep, revise, or leave the thought alone. It stays private unless the director explicitly saves and opts into room use.

Studio first looks for active commitments, favoring the one connected to this stake. If none exist it can cite a linked stake, then the concern’s own settlement condition. These are labeled separately. A missing speaking style or supporting source leaves the original draft available. Only an unambiguous, dated relationship from the observer’s side can support a forecast. The model may abstain. It never receives the partner’s profile. An edit to the evidence invalidates a generated suggestion on save. A small race remains between the final read and write.

In **30-day rehearsal**, open the day-by-day view and choose a person. Expand **Did the rules miss a story?** Each optional comparison sends up to eight headline and concern pairs for the same reader on the same encounter day. This includes misses. The signed-in server rebuilds personal eligibility, versions and cutoffs. The answer must match the numbered pairs in order. A lead or a request for corroboration needs a literal quote from that headline and a question. Check these suggestions against the original wording. A valid quote cannot establish that the inferred connection is right.

Relevance is in comparison mode. The existing rehearsal still chooses attention and scenes from the rules. Closing the page discards unsaved comparisons. The comparison view is for evaluation and does not create a daily task. No automatic subscription, background judgments, automatic scoring or changes to the movie follow from either feature.

## Costs and privacy

Both calls use Studio's existing low-cost text model. An explicit request requires signed-in director access, the current open day and the film’s budget check. A call sends the selected private material to the configured provider. The service role records the numeric usage, task type and outcome through the existing billing function. The billing log contains no prompts or generated text. A failed response with usage is billable. SDK retries are disabled. If the receipt cannot be confirmed, check the ledger before requesting a new call. The budget preflight is not an atomic reservation across concurrent requests.

## Learning from a private observation

The learning code is an offline test harness with a server-only adapter. It does not run as part of the live world or on opening rehearsal. No new database table stores lessons. Private cast comparisons run separately from the film.

1. Freeze the policy version, random seed, one path, feasible actions, dated observations, weighted objectives and decisions before examining outcomes. Only use existing priorities. Omit a decision from learning if the evidence cannot support weights or feasible actions.
2. Build a dated witness log at execution time, independently of later outcomes. For each receipt, offer every action by that actor with a matching witness record for that actor on or after the action and strictly before that person's first receipt of this outcome version. A syndicated copy cannot credit a later action. A correction gets its own version. Same-day order is unknown. Sort by day and ID. Reject old inclusion lists. An optional exclusion needs an eligible decision and a reason. Store vetoes in the private replay, even if all choices were excluded. The judge sees only this person's observation, numbered actions, relevant known fact and dated goal descriptions. Changing a partner's account, a future correction or the hidden cause must leave the request identical.
3. Ask what the observer might believe, with an exact excerpt from the receipt and one classification per goal. A character can mistake coincidence for cause. Record a timing-based interpretation separately and limit it to tentative confidence (0.25). An unclear cause leaves a visible trace with zero update. Reject unsupported quotes or invalid choices. Score a matched cause, a plausible mistake, an unsupported reading and abstention separately in evaluation. Keep the true cause out of both the request and reward.
4. Code maps perceived setback, cost, unknown, gain and achieved to −1, −0.5, 0, 0.5 and 1. Confidence bands are 0, 0.25, 0.5 and 0.8. These are pilot assumptions. Code computes the weighted mean. A neutral result leaves the preference alone. Otherwise move ten percent of the confidence-weighted gap toward the reward, with an absolute daily movement budget of 0.05 per action and situation. Reversals consume that budget too. Only an actual preference change spends the observer's one credit for that outcome. A neutral reading, exhausted daily budget or unchanged value leaves a later receipt eligible. A correction needs its own dated receipt.
5. Capture the exact inputs, output, version and updates as a private in-memory record. Replay checks the frozen opening and uses the recorded response. Replaying makes no provider call. Keep any retained experiment data out of shared run logs and version control.
6. Compare the next feasible move with learning on and off. Both arms use the same five percent exploration draw per decision and a separate seeded ranking to settle ties. Removing an unchosen option cannot reorder the others. An outcome can affect decisions from the following day. Concealment requires a fact known by then. Direct confrontation or escalation needs an available recipient. No simulated answer is inserted as evidence about itself.

## Can a choice change in 30 days?

The repository contains no frozen action preferences or outcome calendar for Johnny and Armand. The 447 person/headline pairs count exposure. They cannot supply either input. Require a private, frozen opening for any cast comparison. Do not assign values to make a particular action win.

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

## Checks before a live experiment

Any future server caller must reconstruct the opening from authorized history using an opaque run ID. Never accept a browser-supplied opening. Freeze the trial before looking at results. Use the same 30-day opening for both arms. Record an unchanged choice as a negative result even if a preference moved. Inspect any difference against the action, who saw the consequence, what they believed, and what they could have done. Remove the disputed observation once and check whether the effect disappears. Keep any world-level explanation separate until evaluating the result.

For a creative pass, the trace must show an action, a believable mistaken inference, a changed later choice attributable to that experience and a visible human cost. The incident must support a one-minute scene without inventing an outcome to make the experiment pass. Never reward drama, a director click or audience metrics. An effect on a synthetic example only tests the mechanics.

Before enabling AI decisions, have two readers label unseen material independently. Compare lead, investigate and quiet against the original rules. Include the six-reader monitoring case, the 30 challenging lookalikes, a blind sample of new reports and at least one quiet day. Test voice differences against the same premise with the speaker identities hidden. Do not train or adjust on that holdout.

## A request that reaches the lab

In **30-day rehearsal**, open **Simulated retests** to see who heard back. It appears only when a qualifying request occurred. The director sees the full calendar, including people still waiting at the end. A new solo scene can open after a character receives a message from someone who got a usable comparison. The rehearsal follows the filters on the page. Opening the panel makes no model call, writes nothing and creates no task.

For this exercise, a character encounters a monitoring report, takes up the matching concern and asks for evidence in front of someone that day. Treat this as a request to compare the same prompt with monitoring visible and hidden. Thinking about a test, hearing someone else ask, asking for help or seeing a market move cannot request one. Several witnesses to one request count once. The current monitoring lead rules limit coverage.

These are fictional lab conditions. They make no claim about actual AI behavior or laboratory reliability.

| Decision | Fixed rehearsal rule |
| --- | --- |
| Can the lab run it? | One chance in five of an explicit refusal in one or two days. Otherwise allow two to five days. |
| What can it report? | One accepted test in four lacks a usable pair. Otherwise the two answers match or differ with equal probability. A single pair establishes neither safety nor intent. |
| Who hears? | Each requester receives a private reply zero to two days after the later of lab completion and the day after their own request. A witness gets no copy. |
| What happens on a retry? | The calendar anchor and report version fix independent draws for the test. Routing also uses the requester. Another request for this version cannot change the result or give the same person a second lesson. |
| When does it stop? | A lab still working at the end stays pending. An undelivered answer leaves the character waiting. Neither counts as a refusal. |

### Private comparison

Use the strict seed and approved plan outside the repository. The offline comparison rebuilds the rehearsal with default filters, no backfill and no optional influence. It requires an exact source version, a matching executed verification and a dated personal witness for each tracked recipient. A mismatch stops preparation. The original plan is left untouched. Never copy these files into the app, a pull request or shared logs.

1. Prepare a private JSON object with `seed` (the frozen rehearsal Seed) and `plan` (firstDay, actors and opening). Save the output before collecting responses.
2. Check the sensitivity table. Provide each independent reviewer with only `audit.system`, the response schema in `attribution.ts` and one `questions[i].input`. Keep the answer with its exact input and ID. Never send the case, link or calendar. An unchanged input can reuse its frozen reply. Do not expose the lab's actual request to the reviewer.
3. For replay supply an object containing `prepared` (the complete first output) and `replies` (one object per question with `id`, `input` and `reply`). An optional `result` must reproduce exactly. Use the same JSON field order. The fingerprints detect accidental edits and do not authenticate files.

```sh
umask 077
node --import tsx scripts/consequence-trial.ts prepare < /private/input.json > /private/prepared.json
node --import tsx scripts/consequence-trial.ts replay < /private/review.json > /private/result.json
```

Compare the decision that prompted the lab with the one the observer credits. The first possible change is tomorrow. Reuse a scheduled decision if present. Otherwise ask privately what the recipient would do next with this fact. No meeting is invented. A reply on the last day adds no question beyond the horizon. Check the same draw with learning disabled, with this one lesson suppressed and with the receipt itself removed. A preference can move without changing a choice. Crediting a different instance of the same action may give an identical update.

This first command tests one response on a fixed path. Its follow-up choice is hypothetical. The next experiment can execute it. Interpretation and learning stay offline.

## What happens after the reply

Open **Simulated retests** in the 30-day rehearsal. Select a day to see a private lab reply, a decision or a message that arrived. The director sees both sides. The rehearsal runs without input and leaves the film unchanged. The lab conditions are fictional. A usable pair is equally likely to match or differ. One pair cannot establish intent or safety.

### How a message can change someone’s day

1. A witnessed request about a monitoring report can produce a private lab reply. The requester can act once, on a later free day while pursuing the same concern. A new cue, an encounter, a pause, a competing concern or incoming evidence can delay the decision past the end of the month.
2. Only people in the original discussion qualify. Both people must have seen the same version independently. The contact must have witnessed the request and participated. Rank them by the sender’s view. Trust of at least 50 ranks ahead of unknown trust. Lower trust closes the route. Within a tier, use the mean of trust and respect, or trust alone if respect is missing. Then prefer someone the sender heard asking for evidence on this report. A separate seeded draw breaks any remaining tie. See **Why this action?** for the reason.
3. Studio drafts two choices from the goal’s test. **Can share the result** is yes, no or conditional. **Wants an outside check** governs whether verification seeks a second reader. Expand **Sharing choices for this rehearsal** to see the matched wording and optionally keep, edit or reset it. A deadline for the work alone does not restrict sharing. A disclosure condition keeps the comparison private. These language rules can still misread a goal. Edits expire on reload. They apply only to fictional messages.
4. On the decision day the sender can wait, withhold a reply they have, verify or challenge an interpretation. Verification stays private unless a usable comparison, permission, an eligible contact and a request for outside evidence all exist. A challenge also requires an open route and usable evidence. There is no established escalation route. A request to check and a private audit use the same verification preference.
5. Only a sent comparison and visible request travel, arriving the next day. A message can bring attention back to the recipient’s own active concern. The ordinary priority rules apply and a fresh source takes precedence. The reader can face a story choice even if it ranks below the first five.
6. The reader uses their own preferences at the next free opportunity. Verification holds that day’s work for a check. Confrontation asks the sender for a second example. Waiting continues the work in silence. This takes the reader’s one follow-up slot for that day. Only an actual question returns the next day. No message reveals private explanations or provides a read receipt. A final-day send stays in transit. A hold makes no claim about project deadlines, emotional scores or trust.

### Where the preferences come from

Both paths use the same feasible-action filter, preference comparison, seeded ties and 5% exploration draw as the learning pilot. No caller can supply a chosen move or preferred recipient. Turning learning off preserves the starting preferences, external conditions and draws.

* In an ordinary rehearsal the starting values come from the person’s own witnessed actions on this concern through the first receipt. Count one encounter per day, treating consultation as verification, pressing as confrontation and pausing as waiting. Divide counts by the number of encounter days plus one. An unseen action starts at zero.
* **Learn from direct lab feedback** measures only whether the requester got a usable pair. For this pilot a usable pair scores +1 regardless of agreement and a declined slot scores −0.5. Confidence is 0.8. Apply the usual 10% update and daily cap of 0.05. Incomplete evidence and a competing witnessed request before delivery give no update. An ambiguous result never implies blame. These are temporary assumptions, with no new model judgment or training between rehearsals.
* A private replay with a verified earlier review uses its frozen preferences for the relevant people and situation. Only the actor’s own dated lessons count. The exact lab receipt activates its reviewed lesson. People outside the plan use their own observed history. The direct lab score never adds a second reward to a reviewed decision.

### Replay a previously judged decision

Use the private `seed`, `plan`, `prepared`, `replies` and `result`. Keep field order. The script rebuilds the prior review and requires one isolated next-day opportunity. It refuses a stale history, competing updates to the same person and situation on the receipt day, or a missed decision date. A stored `comparison` must match the current format and output exactly. Preserve older comparisons separately.

```sh
umask 077
node --import tsx scripts/exchange-trial.ts < /private/exchange.json > /private/comparison.json
```

| Output | What changes |
| --- | --- |
| `on` and `off` | Apply or disable learning. In each run, pick the recipient from the actual discussion and the action from feasible choices. |
| `noLesson` | Suppress just the reply lesson. Keep earlier reviewed updates. |
| `undelivered` | Intercept the chosen message before delivery. The sender still made the same decision. |
| `noReceipt` | Omit this lab reply. Keep the lab calendar. |
| `browser` and `browserOff` | Use only observed history, with direct feedback enabled or disabled. |

Compare `behaviorHash` to distinguish an actual change in the path from a change in private explanations. The full `pathHash` includes both. A change caused by delivery alone demonstrates a consequence. To claim learning changed the story, show a different decision with learning enabled, identify its lesson and show the cost on screen. A quiet result stands.

## What can someone learn from a conversation?

On the rehearsal timeline, a character can notice a missing answer, receive a concrete request, account for time they spent checking something or encounter a second copy independently. The simulation calculates those observations and the next action without calling a model.

| Earlier action | What this person can notice |
| --- | --- |
| Send a comparison, challenge its interpretation or ask for an example | The sender notices a missing answer after one to three complete days. The archived three-day control first notices a Day 8 send on Day 11. A reply arriving that day takes precedence. Missing days and unfinished waits stay quiet. |
| Receive a request for a second example | The request itself is visible. The sender may welcome it or see it as extra work. No cost is assigned in advance. A late answer leaves the earlier silence intact. |
| Check privately or hold work for a check | The next day the actor can account for the time spent. The other person receives no such observation. |
| Withhold, wait or continue in silence | This alone produces no evidence. A later independent copy of the same report comparison can be observed. That does not establish that anyone discovered the withholding. |

A missing answer and a request can each open a decision on a later free day with the same active concern. One follow-up is available per original action. A real reply supersedes an unsent reminder. A character may leave it open. A follow-up message takes a day and delivers only its text. A private search for another example never creates new lab evidence. The exercise stops at this handoff to avoid a self-sustaining loop of reminders.

### What waiting can change

The director’s 30-day rehearsal uses emotional feedback. Older offline seeds omit `emotionalFeedback` and retain the original clock. These are rehearsal assumptions. They have no effect on the film’s mood ledger or approved temperament.

- After deliveries, express stress above rest as a fraction of the distance to the breaking point (minimum span one). Add up to 0.2 for lower happiness or subtract up to 0.2 for higher happiness, using the difference from rest divided by 100. Limit the result to 0–1. At 0.75 or higher a full day can be enough, at 0.4 two days, otherwise three. The sender can worry before a reply is physically possible. This is never evidence of rejection.
- On the first alert only, add 2–10 stress points, rounded from 2 plus eight times that fraction. Several alerts on one day share the increase. Cap the extra strain one point below the breaking point. The underlying daily simulation can still cross the threshold. Existing fear burden stays in the underlying simulation.
- Strain carries into the next exchange and can bring another unanswered request to attention earlier. It fades at the actor’s own recovery rate. A reply removes the remaining strain of that request. A cue easing the relevant fear or favorable news elsewhere halves the applicable strain, rounding relief up. Other causes of stress remain in place.
- On an unanswered follow-up, waiting can make an already acceptable confrontation more attractive. Above 0.4, half the excess temporarily favors asking directly, up to 0.30. This changes neither the long-term preference nor the learning rate.
- A separate, repeatable draw can switch a send or response to the best nonnegative alternative the person can actually take. The risk starts at zero 60% of the way from rest to the breaking point and rises toward 6% at the threshold. The usual pause at the breaking point still applies. No second draw on exploration, tied leaders or a terminal reminder. The recipient sees only the act. A director can expand the pressure trace. Later evidence can teach a lesson about the action taken.

Under **What did they learn?**, expand the hypothetical replay to compare the first eligible unanswered request per sender with higher or lower stress just after the same send. The alternate starts one point below the threshold or at rest. The prior day, action, addressee, recovery rate, evidence calendar and random streams stay fixed. Skip overlapping waits and comparisons where a reply prevents the alternate silence. Viewing both paths is free. Each interpretation still takes a separate call. The short unaided reaction describes urgency. The optional first-person feeling can stand even when the observer cannot draw a lesson. A silence-only attribution must be tentative and based on timing.

### Optional private reading

Open **What did they learn?** on the original rehearsal with both sources, lab learning on, no backfill, and no sharing or society changes. Each requested reading uses **one film-budget call**. Browsing, changing filters and replaying the timeline make no call. The server requires director access, reconstructs the exercise, verifies the selected snapshot, and checks it again after the call. The existing usage ledger records the charge. No story history is written. The view keeps a result across filter changes until the rehearsal reloads or its snapshot changes.

Expand the question under the observation to see what shapes the character’s reading that day. This uses existing records and adds no authoring step. The observer's resting stress, resting happiness, quiet recovery rate and breaking point describe temperament. Current stress and happiness come from the observer’s step on the day the outcome reached them. Remaining active concerns contribute only titles, kinds and faded intensities. They carry no extra reward weight. Trust and respect are their own opening view of the actual correspondent. An unrated person stays unknown. A private act without a correspondent has no such view. The concern behind the exchange contributes its kind, title and remaining intensity after daily fading, if still active. The earlier goal remains dated to the action.

The judge gets this perspective, one person's dated observation, their own action on that thread, what they knew when acting and the wording of their objective. The actor must have witnessed the earlier action. There is at most one originating action by that person on a thread. No decision scores, hidden laboratory state, delivery status or partner explanation enter the prompt. A guessed connection based on timing must stay tentative. Personality can shape a first-person doubt. It cannot substitute for the required quote from the observation, establish a hidden reaction or directly change the reward. Free-form director rationales and the other person's state and ratings stay out. A missing answer alone establishes neither rejection nor a setback. The judge can abstain. No update follows an unclear reading.

A reading compares the actual path with and without that one interpretation. The personal action preference is updated with the existing rate and cap. Evidence about requesting outside verification does not penalize a private check. If the same action has already gained or lost credit that day, keep the observation and skip the isolated appraisal. Each individual reading in the web panel starts from the same original rehearsal. The offline sequence below can carry multiple lessons forward. The panel shows the next decision on that thread, or a later action on the same concern if the thread closes. It can report that there was no later decision. The original timeline stays available. A permanent policy and unattended paid appraisals are outside this exercise.

### Offline comparison

For a previously reviewed run, put the original private exchange input including its verified `comparison` under `parent`. Keep both the source and outputs private.

```sh
umask 077
node --import tsx scripts/observation-trial.ts prepare < /private/parent.json > /private/preflight.json
node --import tsx scripts/observation-trial.ts replay < /private/readings.json > /private/output.json
```

Freeze the first result. New preparations include the personal context by default. Add `--neutral` to the prepare command to reproduce the earlier prompt and evidence alone. Replaying an archived preflight uses its original system and verifies its fingerprint. Show each independent reader only the recorded system instructions, response schema and that question's `input`. Never send the rest of the preflight. The second input contains `parent`, `preflight` and one `{key, input, reply}` entry in `readings` per question. Optional `output` must replay exactly. The script performs no network requests.

* Compare the original rehearsal with learning off to check the earlier lab lesson.
* Compare the same observation with and without its interpretation to isolate learning. Compare against removal of the observation itself to isolate new information.
* The behavior comparison excludes observation-only records and private rationales. The complete path retains both. Examine actual later actions and deliveries. A new observation alone cannot count as a change of behavior.
* Before judging, check the distance between the two leading feasible choices. One update of at most 0.05 cannot reverse a lead greater than 0.05 with the same alternatives and draw. Retain negative results.

### Several lessons in one private rehearsal

Use the local sequence exercise to see whether experience accumulates. It makes no model calls or database writes. It does not schedule any automatic reading or save preferences between runs.

| Command | Input |
| --- | --- |
| `sequence` | The verified `parent` exchange, including its comparison. The earlier trial requires one reviewed lab reply. Its imported preferences stay scoped to the original report and situation. |
| `fresh-sequence` | A private `seed` without imported `experience`. This supports multiple reports. The character’s own encounters and lab feedback supply the starting history. |

```sh
umask 077
node --import tsx scripts/observation-trial.ts sequence < /private/parent.json > /private/step.json
node --import tsx scripts/observation-trial.ts fresh-sequence < /private/cast.json > /private/step.json
```

Start with an empty `readings` array. When `complete` is false, use only `next.system`, the response schema and `next.input` for that observer. Keep the key and trace private. Append `{key, input, reply}` to the input array and run the same command again. An abstention counts as a reading. Keep the first answer. The next observation is rebuilt from the resulting path. Switching modes, editing a response or changing the opening invalidates incompatible later readings.

When complete, compare `baseline` and `outcome`. The baseline keeps the direct lab evidence and suppresses the new interpersonal lessons. The trace records the effective change on each observation. The most a preference can move in one day is 0.05 in total, counting reversals. Separate verification routes share this budget. One observer can receive credit once for the same outcome. If the same incoming copy could explain multiple earlier private choices, leave it in the inbox without assigning credit. Today's readings can first change tomorrow's actions.

For an initial provider check, keep the original rehearsal unchanged and request at most the authorized readings. Use the matched pair when available. Check that each prompt uses the correct perspective, the answer passes the existing schema, an abstention leaves the path unchanged and the billing record contains usage alone. A provider or parsing error is a failed check. Do not retry automatically.
