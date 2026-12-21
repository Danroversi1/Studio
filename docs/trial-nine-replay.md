# Replay the witnessed-exchange experiment

Use the [frozen design](trial-nine.md) and [decision bindings](commitment-decisions.md). Keep the private JSON outside the repository. Run from the project root.

```sh
node --import tsx scripts/development-trial.ts < /private/opening.json > /private/result.json
```

The private input has two keys.

- `archive` contains the [previous replay input](graded-replay.md), including its original property order.
- `opening` binds the private lead ID, dated priorities and the SHA-256 of the frozen design in `protocol`. For each priority supply actor, day, source, weight and the aim it serves. Missing evidence stays missing. The fields `deadline`, `workCompletion`, `permissions` and `personalFavor` are null in this experiment. An optional `hypothetical` clock includes source, day, due, completed, sent, delivered and a followUp with completed, sent, delivered and witness. Only this separate exercise makes the deadline visible to its lead. The lead may choose to ask. A completed check in this exercise comes from the stated scenario.

A private runner can process the 100 independent report-pair cells in parallel with the same verified opening. Call `prepareTrial` once, `runPair` once for each cell from 0 through 99, then `combinePairs`. The latter requires all indices, including every quiet path. Cell assignment is the index modulo 100. The runner checks each indexed reading, update and repair before comparing paths. Same-choice paths share computation within a fixed cell, condition and control. A fixed uncached replay checks each cell and condition. The first index remains primary.

## Read the result

Use the pressure condition at the original reader state. The four nested counts are `doubted`, `withheld`, `afterWithheldAccepted` and `complete`. A standalone acceptance or third-message change can occur without an earlier switch. Count these separately. The edition test requires variation in both report positions. The same report pairs recur across the sample. Repetition does not establish how often people behave this way.

- `apologyNecessary` requires that removing just the apology reverses the final send in a complete chain. Removing a follow-up entirely tests the effect of receiving contact.
- `apologyOpportunities`, `apologies` and `eligibleOvertures` count runs between the second and third checks. An attempt can occur even when the reader felt no injury. A reader who felt no injury has nothing to repair.
- The action-only control disables the preference updates. The combined control also disables exchange adjustments and demand pressure. Both retain ordinary memories, theory of mind, prior observed tactics and knowledge of one's own sent messages. The old comparison bundles the former acceptance cutoff with absence of the apology option. Change counts compare recipient, day, help and update choices, including an unavailable opportunity.
- On a separately authorized follow-up, a confirmed kept or broken word can shift direct routing by at most 0.05. The checker's own evidence at decision time is required. The safety task remains independent. A personal favor requires a separate offer and policy. Hearsay alone produces no shift.

## Watch a private playback

In the director's rehearsal, choose **Open trial file** and select a curated `studio-playback-v1` JSON. The viewer checks the cast, file size, chronology and fields. It reads the story in memory and cannot alter a rehearsal, contact another service or change the film. The file carries the primary story first, followed by explicitly labeled controls, sensitivity checks or illustrations. These are director notes. Matching cast IDs confirms compatibility only. It does not certify the origin of the notes. Raw inputs and audit ledgers are deliberately incompatible with this player.

**Try a second check** uses this tab's ordinary rehearsal and earlier witnessed choices. Only an already delivered question can be tried again. A review can keep, revise or skip suggestions. A partial history leaves blanks. The current action scale groups consulting and verifying together. The panel names the source tactic for each day. Transfer to a different type of question requires testing that question without changing the engine.
