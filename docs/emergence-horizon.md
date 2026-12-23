# Did another month give the characters a chance to change?

**V6 failed 0 of 8, with 6 required.** Neither the research pair nor the home pair met in days 31–60. The extra month added no action, lesson, appointment outcome or changed evening. The earlier switch from proposing a test to asking for clarification remains a tie resolved by experience in four histories. Extending the horizon gives it no additional evidentiary weight.

The [protocol](../benchmarks/learning-emergence-v6.md) and [fingerprint](../benchmarks/learning-emergence-v6.json) were committed in 954f61b before the first control. Only elapsed time changed. Each calendar ran continuously through day 60 for three people. All eight calendars used the same private opening. Every first-month agenda and control matched v5, as did every first-month learning history after the gate opened.

## Two separate limits

The ordinary agenda engine staged one research meeting and one home meeting per calendar in the first month. It can bring people back when their circumstances change. The offline benchmark takes only the first invitation per relationship. It then allows exchanges at the opening and 1, 3 and 7 days later. The last possible return was day 8 in two calendars and day 9 in six. Additional time cannot reopen one of these sequences.

| What was measured | Days 1–30 | Days 31–60 |
| --- | ---: | ---: |
| Character days per calendar | 90 | 90 |
| Ordinary research scenes per calendar | 1 | 0 |
| Ordinary home scenes per calendar | 1 | 0 |
| Decisions with relevant evidence across calendars | 44 | 0 |
| Untied decisions within the 0.40 limit | 28 | 0 |
| Learning updates across calendars | 40 | 0 |
| Histories with a changed home exchange | 0 | 0 |

The [control scan](../benchmarks/learning-emergence-v6.control.json) verified all 1,440 character days. Twenty decisions had a unique lead within the cap after two tactics had been tried. Only one of those, a research choice, preceded another home opportunity. The [paired comparison](../benchmarks/learning-emergence-v6.paired.json) reproduced the exact [v5](emergence-exploration.md) choices and results for each calendar. The control and paired digests stayed identical to v5. A separate agenda digest covers all 60 days.

## Why the ordinary agenda stayed quiet

A separate [follow-up check](../scripts/horizon-followups.ts) inspected the verified control agendas after scoring. Across the eight calendars, each relationship had 240 days in the second month with both goals available and the visitor's relevant concern active. The visitor was never holding back. There was no change of direction by the visitor, stress threshold crossing, relevant cue, linked director event or new outreach from the responder. No next-day reply was pending when the second month began.

In this opening, an unresolved concern remained active for 30 more days without prompting another conversation. The frozen input supplies no further reports or readings in month two. We cannot infer how often a live rehearsal with fresh inputs would bring these people together. The follow-up check is descriptive and cannot affect the result.

## Reproduction

Public tests use synthetic agendas. They check late openings, carry across day 30, a booking on day 59, exclusion of day 61, and a change on day 60 that both replays must restore.

```sh
node --import tsx --test tests/unit/horizon*.test.ts
```

For an authorized offline replay, use the original file from #55 outside Git. No provider, database or scheduler access is needed.

```sh
node --import tsx scripts/horizon-fingerprint.ts < "$OPENING" | diff - benchmarks/learning-emergence-v6.json
npm run --silent benchmark:horizon -- scan --json < "$OPENING"
npm run --silent benchmark:horizon -- score --json < "$OPENING"
node --import tsx scripts/horizon-followups.ts < "$OPENING"
```

Remove `--json` to see tables. The scan returns 0 when complete. Scoring repeats the gate and returns 0 for a pass, 1 for the measured failure here or 2 for blocked or invalid scoring. The 0.25 per-credit limit, rolling 30-day 0.40 budget, recordings, pressure stream and two-replay standard are unchanged. No live settings or story data changed.
