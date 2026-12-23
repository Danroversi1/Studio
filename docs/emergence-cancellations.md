# What the couple learned after a cancellation

**They finally spent an evening together.** In calendar 1 the responder cancelled on day 3. The caller waited two weeks, then proposed a time on day 17. Both arrived on day 18. Learning off produced seven agreed evenings over 60 days. The responder moved and cancelled every one.

All eight timing variants of one opening followed that pattern. The later openings shift those three days to 4, 18 and 19. The [protocol](../benchmarks/learning-emergence-v10.md), [fingerprint](../benchmarks/learning-emergence-v10.json) and implementation were [registered before the control](https://github.com/Danroversi1/Studio/commit/0a891c9991b4e7994958f0d6e648f97aa3d062b8). This experiment is offline. It uses the same daily agendas as [v9](emergence-commitments.md).

## Why work kept winning in v9

The [agenda audit](../scripts/cancellation-priority.ts) verified the saved v9 control. The independent check won all 60 days in every calendar. Each had one relevant report, no lab reply, no deadline and no change in the check's intensity. It outweighed the accepted evening on all 58 or 59 remaining days per calendar. Only the actual two scheduled dates were attempted. Examining other days did not create any appointments.

The [opening](../lib/rehearsal/emergence-opening.ts) requires zero fade. The [engine](../lib/rehearsal/engine.ts) reduces temporary attention but keeps a concern active while its faded intensity is positive. A [retest](../lib/rehearsal/retests.ts) can complete a request without closing the underlying concern. The [cast projection](../lib/characters/living-cast.ts) filters resolved concerns, but no such resolution enters this frozen agenda. The check cannot clear itself here. These cancellations tell us little about what the responder would choose after the work was finished.

V10 leaves that problem intact. It changes the decision on a reserved evening. The independent check still wins the daily agenda and never names a partner. The rule requiring a named partner for a fresh call still excludes the responder from initiating. We cannot infer that the responder deliberately avoids calling.

## What each person saw

**The caller** received an explicit cancellation. The original appointment ended. The wish for time remained active. The caller crossed the threshold to reach out after 14 days with learning on, compared with 7 days off. Suppressing the learned reluctance at the earlier opportunity or withholding the broken-date lesson restored the earlier call. The reasons log separates private hesitation from delivered speech. A private pause consumes the crossing and can last until eligibility or pressure changes.

**The responder** heard a new proposal for a specific time. The partner's private hesitation never reached the responder. The registered rule treats having to reopen an agreed evening as a small cost. This is an authored judgment. The source of the lesson is the renewed request alone. The number of days waited, disappointment and a colder tone were never supplied as evidence. The sender's original proposal took no automatic penalty. The later adjustment applied only to a reserved evening with the same partner, concern and role.

The two registered replays agreed that the responder would have asked to move the second booking without that cost. A separate [follow-up](../scripts/cancellation-followup.ts) traced the same booking to its end. These are conditional comparisons within the learning run. The control followed a different calendar of calls.

| Replay of the second booking | Decision on the agreed day | What happened next |
| --- | --- | --- |
| Learning on | Protected the time | Both attended that evening |
| Ignore the cost for this decision only | Proposed a change | Both attended the following evening |
| Withhold the one lesson throughout | Proposed a change | The responder cancelled the replacement. A later booking brought them together 16 days after the original learning run's first attendance |

The first attendance was day 18 or 19 with the lesson and day 34 or 35 without it. Removing that one lesson still allows the responder to learn from a later exchange. Turning off all learning removes that opportunity.

## What counted

**Strict result was 0 of 8 dated histories. Six were required.** The [control](../benchmarks/learning-emergence-v10.control.json) contained seven sequences without dates. There were 16, 40 and 64 supported positive leads under 0.25, 0.40 and 0.60 respectively. All were initiator choices. None followed two tried tactics in that role. The control opened the gate for the [paired comparison](../benchmarks/learning-emergence-v10.paired.json).

The caller's later proposal came from a four-way tie after the earlier question lost weight. Suppressing the route preference locally restored a question. The caller also returned on a different day from the control. Neither result establishes a unique tactic reversal at the same opportunity followed by a changed two-way exchange on a later day. The verified delay and the verified protection decision each occurred once per calendar and earn no strict votes. The responder's booking decision is recorded separately from the pair's attendance.

| Pair and condition | Conversations on days 1–30 | Days 31–60 | Cancelled bookings | Kept bookings |
| --- | ---: | ---: | ---: | ---: |
| Home, learning off | 4 | 3 | 7 | 0 |
| Home, learning on | 2 | 0 | 1 | 1 |
| Research, either condition | 2 | 1 | — | — |

Counts are per calendar and include the opening. [Role-level traces](../benchmarks/learning-emergence-v10.reasons.json) map every calendar to one-based trace numbers. A move, acceptance or arrival adds no conversation. The home thread closes on attendance, which explains the empty second month with learning on. Separate plans and private withdrawal were reached in synthetic tests only. The eight calendars provide timing variations of one story.

The next question is what happens if the independent check can actually finish. A useful comparison would keep the appointment and learning rules fixed, then contrast a witnessed result satisfying the existing settlement condition with an inconclusive result and no reply. A missing reply would leave the question open.

## Reproduction

The unit tests use only synthetic worlds and public summaries.

```sh
node --import tsx --test tests/unit/cancellation-*.test.ts
```

An authorized private replay uses the frozen file from #55 outside Git. The registration command reads the opening without simulating. Run the control first.

```sh
node --import tsx scripts/cancellation-priority.ts < "$OPENING"
node --import tsx scripts/cancellation-fingerprint.ts < "$OPENING" | diff - benchmarks/learning-emergence-v10.json
npm run --silent benchmark:cancellation -- scan --json < "$OPENING"
npm run --silent benchmark:cancellation -- score --json < "$OPENING"
npm run --silent benchmark:cancellation -- score --reasons < "$OPENING"
node --import tsx scripts/cancellation-followup.ts < "$OPENING"
```

Omit the output flag to see tables. The score command checks the control again. Exit 0 indicates a completed scan or a passing score, 1 a measured failure and 2 invalid input or blocked scoring. Both explanatory scripts verify their reference results and supply no votes. No service, provider or scheduler is involved.
