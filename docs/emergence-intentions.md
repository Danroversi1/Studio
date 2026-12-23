# Can an intention survive until the next conversation?

**The home caller waited ten days to ask again after receiving a vague offer. Without learning the wait was seven days.** Removing the learned reluctance and, separately, removing the lesson from that offer each brought the call back to its original day. The caller still asked the same question.

The [protocol](../benchmarks/learning-emergence-v8.md), [fingerprint](../benchmarks/learning-emergence-v8.json) and code were committed in [8dd6aa9](https://github.com/Danroversi1/Studio/commit/8dd6aa92afb95ee533a9f7ab8f83cff90afaaa4e) before either control. This is a 60-day offline experiment with one opening and eight timing variants. No live story, schedule or model is involved.

## Could the caller say yes in v7?

No. The shared options let the caller propose a new time. They gave the caller no turn to accept a time proposed in the reply. Only two proposals in the same exchange could reserve an evening. Hearing a proposal gave the asker no credit. V7 carried over no lessons from v2. Repeating the question in both arms provides no evidence of a learned refusal.

V8 adds a closing turn to that exact exchange. The requester can accept or pause. An authored rule uses current availability, strain and competing plans. The repair alone produced nine acceptances in every calendar. A synthetic test with two available participants confirms that a question, proposal and acceptance can lead to two arrivals and one settlement. The same test with a competing priority leaves attendance unresolved.

## Conversations per pair per calendar

Every timing variant gave these counts. Month one includes the opening invitation for each pair. A closing reply or an attendance check adds no meeting.

| Condition | Home days 1–30 | Home days 31–60 | Research days 1–30 | Research days 31–60 | Times accepted | Evenings confirmed |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [V7 control](emergence-initiative.md) | 3 | 2 | 2 | 1 | Unavailable | 0 |
| Acceptance only, original one-day window | 5 | 4 | 2 | 1 | 9 | 0 |
| Acceptance and 14 days, learning off | 5 | 4 | 2 | 1 | 8 | 0 |
| Acceptance and 14 days, learning on | 4 | 4 | 2 | 1 | 7 | 0 |

The repair alone increased contact. In v7 a proposal eased pressure and the caller waited twelve days. Once an accepted booking came due with incomplete attendance evidence, the existing rule restored unresolved pressure. The next conversation came after seven days. The earlier proposal had gone into a booking, so a later question could no longer count as a setback against it.

## What happened at home

In calendar 1 the caller asked on day 1, the responder proposed a time and the caller accepted. On day 2 the caller attended. The responder’s top goal was unrelated to the appointment, so the engine skipped that person’s attendance action.

On day 8 the caller suggested an evening. The responder offered to rearrange things without committing to that time. These two moves came from the frozen recordings in **both** 14-day arms. Their consequence was eligible to teach. The no-learning caller asked again on day 15. The learning caller waited until day 18. Calendars with a later opening shift these dates by one day. The research pair waited 24 days to meet again, so both research intentions expired unused.

The [anonymous traces](../benchmarks/learning-emergence-v8.reasons.json) map each calendar to one-based trace numbers for the repair, control and learning conditions. Each trace includes the intentions and reasons, actual moves, closing replies, appointment checks, and the days when a top goal named a partner.

## What the engine left undecided

The central character's winning goal named neither partner on any day evaluated for outreach. This rule made initiating ineligible. It gives the director no basis for attributing deliberate avoidance.

Across the learning calendars the caller accepted seven times each. In four calendars the last booking fell on day 61, beyond the horizon. Every booking due within the experiment had the same incomplete record. The caller attended. A different winning goal blocked the responder's attendance check. No cancellation was delivered. The result cannot tell us whether the responder showed up, broke a promise or intended to stay away.

The next useful test would let an accepted commitment compete with the next day's other priority. The character could protect the time, renegotiate or cancel. Attendance would still need its own evidence.

## Strict learning result

**0 of 4 dated histories passed. Three were required.** The [control scan](../benchmarks/learning-emergence-v8.control.json) found 80 positive leads below 0.40 among 120 decisions with earlier evidence across the eight variants. Of those, 64 followed two tried tactics and had a later home opportunity. Each dated history had two timing variants. Removing dates leaves just two sequences.

The [paired comparison](../benchmarks/learning-emergence-v8.paired.json) found one independently proven delay per calendar. Later calls fell on different dates, leaving different prior histories. Only the first delay satisfied the matched-history test. The repeated private hesitation days add no votes. No unique winning move changed to another unique winner with a later home exchange restored by both replays. The timing effect is a separate finding.

## Reproduction

Run the public tests without the private opening.

```sh
node --import tsx --test tests/unit/intention-*.test.ts
```

For authorized reproduction, use the original file from #55 outside Git. No database, scheduler or model access is needed.

```sh
node --import tsx scripts/intention-fingerprint.ts < "$OPENING" | diff - benchmarks/learning-emergence-v8.json
npm run --silent benchmark:intentions -- scan --json < "$OPENING"
npm run --silent benchmark:intentions -- score --json < "$OPENING"
npm run --silent benchmark:intentions -- score --reasons < "$OPENING"
```

Omit `--json` to see the tables. The scan runs the one-day repair comparator before the 14-day control. Both score commands repeat the gate. Exit 0 indicates a completed scan or a passing score, 1 the measured failure here, and 2 invalid input or blocked scoring. The registered results reproduce in UTC and America/New_York.
