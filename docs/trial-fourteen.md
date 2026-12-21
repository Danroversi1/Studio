# Trial 14 · Does a cost change a habit again?

Freeze before scoring. No policy edits. Only the calendar blocks change. Keep [Trial 13](trial-thirteen.md) intact, including the assigned reward. A usable document plus a reported missed joint review earns −1. This tests a response to a recorded delay under an imposed objective. It cannot identify a preference for protecting another person's time.

Use the original private Trial 10 audit on stdin and the raw private Trial 13 result as the second argument. Verify the source hashes and the opening. Replay blocks 1–4 of both cohorts first and require all eight ledger digests and both primary paths to match. Only then run blocks 5–8 using the same cost-calendar-v1 key, schedule, choices, authored opening, availability draws, request semantics, personal records, three interventions, coverage guard, 0.01 fragility threshold and 64 policy streams. Each cohort has 256 fresh calendars and 16,384 cells. Index zero within each sample is primary. Repeat the whole exercise twice. Keep fresh evidence separate from the original. Preserve every digest. Do not search for a better seed.

The endpoint is an eligible change from cumulative experience followed by an isolated return under all three controls. Replication requires at least ten calendars and two policy streams among eligible paths and, conservatively, also among returns clearing every margin check. Show counts including fragile cases, the top three calendar counts, and the stricter single-origin chain separately. Failure of the first guard means unavailable. The earlier bound still rules out an initial change for three of the four roles. No claim about the cast or how often this happens outside this exercise.

For every deliberate change from resetting intake, explain the chosen action's margin over the displaced action. For an isolated cost reaction explain the margin over the preceding choice. Include only the actor's own earlier matching receipts. Begin at the opening gap, sort by absolute signed contribution after individual 14-day decay, show the first three and include a relevant notice if not already shown. Balance the remaining changes, rounding and clamp against the actual final gap. A ranking of contributors cannot identify a sole cause.

For every return, compute a Day 30 ranking for an analogous situation with the same partner from receipts through Day 28. Compare with leaving the last credit out. Do not draw an action or announce a new issue. Report checking, pressing, waiting, ties, the gap above waiting, and whether contact weakened against its starting advantage. No claims about a later month or unobserved feelings. The standing-watch test is separate and cannot rescue this verdict.

```sh
node --import tsx scripts/habit-replication.ts freeze /private/result13.json < /private/audit10.json
node --import tsx scripts/habit-replication.ts run /private/result13.json "$PIN" < /private/audit10.json
```
