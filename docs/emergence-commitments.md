# What happened to the evening they agreed to?

**The responder asked to move the evening, the caller agreed, and the responder explicitly cancelled on the replacement day.** All eight timing variants of the same opening produced this sequence, with learning on and off. That last message gives the caller direct evidence of a cancellation. In [v8](emergence-intentions.md) the responder's attendance was unknown.

The [protocol](../benchmarks/learning-emergence-v9.md), [fingerprint](../benchmarks/learning-emergence-v9.json) and implementation were committed in [c89f0bc](https://github.com/Danroversi1/Studio/commit/c89f0bc0a7833618c92eb64af840624917be5817) before the first control. This is an offline experiment with unchanged agendas, no new story inputs and no provider calls.

## What the two people witnessed

In calendar 1 the caller asked for time on day 1. The responder proposed an evening and the caller accepted. On day 2 the responder cited a conflicting obligation and proposed day 3. The caller agreed. On day 3 the responder cancelled, citing another priority. Calendars with a later opening shifted both dates by a day. The general reasons varied with timing.

The [role-level traces](../benchmarks/learning-emergence-v9.reasons.json) separate private choices visible to the director from notices addressed to a partner. Each calendar points to one-based trace numbers. The caller saw the proposed date, reason and eventual cancellation. The partner's private priorities were unavailable to the caller. There were no arrivals.

A change of date requires explicit agreement and preserves the original obligation. It earns no interim reward or penalty. The delivered cancellation gave each person one negative update tied to their original action. The caller's question and the responder's proposal both lost weight. The scoring rule measures progress toward a shared evening. It cannot establish who was at fault.

## Could the replacement have worked?

The [integration test](../tests/unit/evening-play.test.ts) holds the initial agreement, conflict, move and assent fixed. When the conflict clears on the replacement day, both participants attend and receive credit. When the conflict persists, the responder explicitly cancels. Missing delivery or a declined move provides no evidence of cancellation.

The [post-run check](../scripts/evening-coverage.ts) examined every remaining day in the frozen agenda without adding any meetings. In each calendar there were 58 or 59 days after the original exchange. The responder's goal of an independent check outweighed the evening on every one of them, even with the existing commitment weighting. The caller could protect every evening. A different date alone could never have solved this conflict.

Two authored choices matter. V9 applies the existing goal weight to the due-day comparison and allows one move to the next evening. A second conflict then requires an explicit cancellation. Under these assumptions the frozen priorities make the result predictable. Learning did not cause it. The booking supplies the partner on its due day. The ordinary rule still requires the winning goal to name the other person before a new call can begin. That eligibility rule supplies no evidence of deliberate avoidance.

## Conversations and learning

Counts are per calendar. Both v9 arms agree. The first month includes the original invitation for each pair. Booking updates are recorded separately.

| Pair | Days 1–30 | Days 31–60 | Follow-ups initiated by a character |
| --- | ---: | ---: | ---: |
| Home | 1 | 0 | 0 |
| Research | 2 | 1 | 2 |

**Strict result was 0 of 8 dated histories, with 6 required.** The [control scan](../benchmarks/learning-emergence-v9.control.json) opened the gate on 16 supported positive leads under 0.40, all initiations. No supported choice followed two tried tactics. There were five sequences when dates were removed. These are timing variants of one opening.

The [paired comparison](../benchmarks/learning-emergence-v9.paired.json) found five updates per calendar, three from research and two from the cancellation. No action or attendance changed. The first cancellation closed the home thread on day 3 or 4. Neither person had a later home turn on which to use that experience. The two home intentions resolved with the booking. Both research intentions expired before the next conversation.

**Learned timing changes** were measured separately. V9 had zero proven delays. V8's three-day delay followed a vague reply when the caller proposed a time. That exchange never occurred here. No delay counts toward the strict score.

The next useful test would close the individual booking after cancellation and check whether the underlying desire for time together remains active. A new conversation would still need an eligible caller and a fresh pressure crossing. No extra meeting is assumed.

## Reproduce

The public tests use synthetic scenarios and the anonymous reports.

```sh
node --import tsx --test tests/unit/evening-*.test.ts
```

For authorized local replay, use the original file from #55 outside Git. No database, provider or scheduler is needed.

```sh
node --import tsx scripts/evening-fingerprint.ts < "$OPENING" | diff - benchmarks/learning-emergence-v9.json
npm run --silent benchmark:commitments -- scan --json < "$OPENING"
npm run --silent benchmark:commitments -- score --json < "$OPENING"
npm run --silent benchmark:commitments -- score --reasons < "$OPENING"
node --import tsx scripts/evening-coverage.ts < "$OPENING"
```

Omit `--json` to print the tables. A completed scan exits 0. Both score commands repeat the control gate and exit 0 on a pass, 1 on the measured failure here and 2 on invalid or blocked scoring. The explanatory check verifies the saved controls and paired output before reporting coverage. It has no effect on scoring.
