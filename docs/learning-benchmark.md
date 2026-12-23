# Does a lesson change what happens at home?

Run from the repository root with the usual dependencies installed. The benchmark runs locally, uses built-in readings and costs $0. It needs no credentials, database, scheduler, external data or model.

```sh
npm run benchmark:learning
npm run --silent benchmark:learning -- --json
```

Exit **0** means at least seven of the ten primary seeds passed. Exit **1** means the experiment ran and missed the threshold. Exit **2** signals invalid arguments or an evaluation error. The unit suite tests the measuring code separately, so it can pass while learning falls short.

## Frozen comparison · learning-v1

Each seed runs the ordinary rehearsal engine for 30 days twice. Only the native action preference switch changes. Both runs start from separate copies of the same fictional world, with the same actors, relationships, public evidence, deadlines and random draws for equivalent choices. They retain emotional feedback, relationship learning, memory and responses to silence. No history, lessons or future actions are planted.

[The fixture](../lib/rehearsal/learning-fixture.ts) uses January 1–10, 2026 as the engine's ten calendar seeds. Lou and Zed are research peers. Lou and Ari share a home. Ari edits a publication and Noor verifies public reports. Six reports appear on days 2, 6, 11, 15, 20 and 24. A second reader sees each the next day. Ari has booking deadlines on days 10, 19 and 28. Later choices can change which messages arrive.

The unit test pins the SHA-256 of all ten inputs to `f58f6a1d21f017ee9c835b4fb040407e2ca08decca12b8141895619b245a5493`. Keep this comparison for future engines. Give changed fixtures a separate version and score.

## What earns a pass

A seed earns one pass when **all three** checks hold for the same sequence.

1. **A learned preference changes a performed action.** Match the actor, day, decision, evidence, contact, starting preferences, stress, costs and draws. Skip exploration and lapses. Count a dispatch, answer or follow-up recorded on the step, including a deliberate wait. Withholding learned preferences at that choice alone must restore the control action.
2. **An earlier logged lesson explains the change.** Match the actor and situation, then verify the original request and later receipt against the lab calendar. Replay without just that update, preserving the receipt. Earlier actions must remain the same and the control action must return. This conservative test can miss effects that require several lessons together.
3. **A later evening changes.** Compare the people and visible acts in each home encounter by day, including whether it happened. The engine stages dinner before that day's lab choices, so only subsequent evenings qualify. Both replays must restore the control evening. Private thoughts, questions and preference scores earn no credit.

The table counts nonzero updates under **Lessons**, comparable opportunities under **Matched**, and those with changed preferences under **Used**. **Flips** pass the first check and **Traced** pass the first two. **Home on/off** counts meetings. **ΔHome** counts different dates and **Linked** counts those that pass the replay checks. A meeting moved one day can change two dates but earns at most one seed. The JSON includes the observation, credited and delivered request IDs, decision ID, preference values and changed evening acts.

**Wrong** counts action-changing lessons credited to another real request. **Risk** flags a narrower possible mistake when a lack of lab capacity discourages a later private check. The simulation establishes the cause of the refusal. It cannot establish whether waiting was a bad choice.

## Baseline on 870daae

**FAIL · 0/10 seeds passed the 7/10 threshold.** There were 33 updates and 60 matched choices. Of those choices, 43 used changed preferences. Six changed a performed action, all breaking ties. All 52 home encounters in each arm matched by date and visible act.

| January seed | Lessons | Matched | Used | Noor on day 9, off → on | Linked dates | Result |
| --- | ---: | ---: | ---: | --- | ---: | --- |
| 1 | 3 | 4 | 3 | Wait → share | 0 | FAIL |
| 2 | 4 | 7 | 5 | Wait → share | 0 | FAIL |
| 3 | 2 | 5 | 3 | No flip | 0 | FAIL |
| 4 | 2 | 6 | 4 | No flip | 0 | FAIL |
| 5 | 4 | 1 | 1 | No flip | 0 | FAIL |
| 6 | 4 | 7 | 5 | Private check → wait | 0 | FAIL |
| 7 | 2 | 5 | 3 | Wait → share | 0 | FAIL |
| 8 | 3 | 6 | 5 | Wait → share | 0 | FAIL |
| 9 | 6 | 13 | 9 | No flip | 0 | FAIL |
| 10 | 3 | 6 | 5 | Wait → share | 0 | FAIL |

No traced change credited the wrong request. Seed 6 raised one warning. Noor requested a test on day 3. On day 7 the lab had no slot. The resulting −0.05 adjustment to verification led Noor to wait on day 9 instead of privately checking what the lab needed.

## Unscored deadline check

In five primary seeds, Noor's message reached Ari on the day of a booking deadline. The deadline took precedence. After seeing the baseline, we repeated all ten pairs with only that day-10 deadline removed from both arms. In seeds 1, 2, 7, 8 and 10 the same home exchange shifted from day 13 with learning off to day 14 with learning on. Seed 8 also gained a linked meeting on day 26. Seed 1's extra day-24 meeting failed the replay check.

Those runs are reported separately and cannot enter the primary score. The result shows that a deadline can mask an effect on timing in this fixture. Even a passing score would establish that learning changes behaviour. Whether a change helps a character achieve a goal needs its own test.

The [goal learning experiment](goal-learning.md) reuses these exact inputs and reports a second score requiring a strict reversal of preference.
