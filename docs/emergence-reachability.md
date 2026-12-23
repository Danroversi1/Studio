# Can the Emergence cast use a lesson?

**No supported decision was within reach at any of the three thresholds.** This is a control-only result. Learning on Emergence was never run. A zero pass rate would misstate what we measured.

We committed the [input fingerprint](../benchmarks/learning-emergence-v1.json) and [protocol](../benchmarks/learning-emergence-v1.md) at `a9a8a62` before the controls. The [aggregate results](../benchmarks/learning-emergence-v1.control.json) cover ten 30-day calendars. All ten produced the same history. The ten copies give one distinct trajectory.

| Control decisions across all ten calendars | Total | Lead < 0.25 | Lead < 0.40 | Lead < 0.60 |
| --- | ---: | ---: | ---: | ---: |
| Performed exchange choices | 0 | 0 | 0 | 0 |
| Competing priorities | 300 | 280 | 300 | 300 |
| Exchanges with applicable earlier evidence | 0 | 0 | 0 | 0 |
| Priorities with applicable earlier evidence | 0 | 0 | 0 | 0 |

Each calendar had 30 competing priorities, including 28 leads below 0.25. There were no ties or rank conflicts. The counts are cumulative and exclude exactly equal thresholds. Both the raw lead and the lead after contextual costs must fit against the same eligible alternative. Opportunity is an upper bound, since the judge could abstain or reinforce the winner.

## What blocked learning

Johnny had two active concerns and made every priority comparison. Ilya and Marie each initiated a meeting with him. The current policy credits the person who asked a question when a reply gives that person evidence. Johnny answered both times. Neither initiator had a second active concern to choose over the first. The person with a choice and the people with evidence were different.

On day 2 Johnny had a verification goal in response to a report. No other character witnessed him request a comparison. That leaves zero lab requests, receipts or subsequent exchange choices. An intention alone never opens a lab thread.

**Keep 0.25 per lesson and 0.40 per concern.** Increasing either cap cannot supply a missing consequence. A next test should connect a responder's own observable consequence to a later decision that responder can make. For example, a partner coming back with a question left open could provide evidence about deferral. It could not establish what the partner thought privately. Freeze the new rule before evaluating it. This PR leaves the opportunity structure unchanged.

## Two separate commands

```sh
npm run --silent benchmark:emergence < /private/learning-emergence-v1.private.json
npm run --silent benchmark:emergence -- --json < /private/learning-emergence-v1.private.json
npm run benchmark:goals
```

The first two forms read the same private input from stdin. The scanner has no learning option or provider. Exit 0 means a valid coverage measurement, even if the recommendation is to stop. Invalid input or an unsupported argument exits 2 without echoing input. The control observer records the occurrence and ownership of a receipt and bypasses rating before it could assign credit.

The last command scores only the original synthetic worlds. The new initiative column requires a changed priority and an observable difference in a meeting with the same partner about the same concern. Both withholding the preference at that choice and withholding just the earlier credit must restore the original priority and visible meeting. Earlier acts must survive and the source observation must remain. Priority selection precedes meetings, so the same day's meeting can count here. End-of-day exchanges still require a later evening.

Ari's delayed request passes in 10/10 calendars, all driven by a single repeated day-4 tie. Strict initiative passes are 0/10. The strict exchange result remains 0/10. Neither a tie nor an initiative can rescue the exchange score.

## What was frozen

- Johnny, Ilya and Marie came from the two current, approved frames. The opening binds all three current profile and rule revisions, the approved relationship codes, and digests of private rule, knowledge and frame text. Only codes reach the simulation. All three optional opening-move maps were empty, so the engine used its normal defaults.
- The day-1 opening uses the actual moods, temperaments, concern intensities, attention and existing inertia rule. No numeric exchange preferences are stored. The engine derives them from witnessed tactics when the first eligible choice occurs. There was no such choice here. No other film or synthetic prior filled the gap.
- The normal evidence mapper processed 88 snapshots, 33 linked market observations, the eligible character reaction rules and the original protagonist delay. There were no director beats at this opening. No social experiment was assigned. For each linked commitment only its presence matters to the offline weighting rule. No previous rehearsal outcome or private lesson was imported.
- Ten consecutive draw keys start at the real anchor, November 20, 2026. The dates, available evidence, pressure levels and roles are fixed before varying the draw key. The input ends at story day 30. The date cutoff is December 23, 2026.

## Reproducing the freeze

Use the prepared private copy for a fully offline review. Its normalized digest must match the committed fingerprint. Keep this copy outside Git. The project-specific [read-only extract](../scripts/emergence-opening.sql) is provided for authorized verification against the original source while approvals and inputs still match. Run it only in a private director environment and pipe the result directly to the fingerprint tool.

```sh
psql -XAt -v ON_ERROR_STOP=1 -v project="$PROJECT_ID" -f scripts/emergence-opening.sql |
  node --import tsx scripts/emergence-fingerprint.ts
```

The fingerprint tool prints only a digest and the protocol name. The scan accepts either the exact export or the prepared copy. It rejects source drift before executing any control. This export is intentionally specific to the current day, schema and cast. A changed source needs a new version. Do not replace the original fingerprint or upload a private export to Git.
