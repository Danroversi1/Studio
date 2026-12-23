# When the research check ends, who calls first?

**After the cancellation, the researcher called first in both calendars where a usable result arrived before the couple met.** The caller proposed a time. The partner answered with a question. They had no agreement yet. Nine days later the partner proposed a time, both agreed and they met the next evening.

The return call took place on day 15 or 16. The researcher's cancellation lesson came from the reply to that call, so it could not have caused the call. It could have affected the booking that followed. Removing it left the decision and the arrivals intact. In these two cases ending the competing task was enough to protect the evening.

With the check still open the same lesson mattered. Across all eight inconclusive and all eight no-reply variants, removing the researcher's first cancellation lesson produced another reschedule and cancellation. The couple first met 16 days later.

These are offline comparisons of one opening. The [protocol](../benchmarks/learning-emergence-v11.md), [pin](../benchmarks/learning-emergence-v11.json) and implementation were [committed before the first scan](https://github.com/Danroversi1/Studio/commit/1a328ec90ce26a035ebc96c76dff8e6d40e923d0).

## The day of the answer matters

The ordinary seeded result was a usable comparison in which the two answers differed. All eight calendars share a single report version and draw. The seeded and conclusive paths therefore coincide. The researcher saw the report on day 2 or 3. The lab replied five days after filing. In six variants the earlier peer conversation preceded the report and the next qualifying proposal came weeks later.

| Condition | Calendars | Receipt day | First evening with learning | Without the first cancellation lesson | Learning off |
| --- | --- | --- | --- | --- | --- |
| Seeded or conclusive, early | 3, 4 | 7 | 25, 26 | 25, 26 | 11, 12 |
| Seeded or conclusive, later | 1, 2, 5, 6 | 30 | 18, 19 | 38, 39 | 31 or 38 |
| Seeded or conclusive, latest | 7, 8 | 31 | 18, 19 | 39 | 38, 39 |
| Inconclusive | All eight | 7, 30 or 31 | 18, 19 | 34, 35 | None |
| No reply | All eight | None | 18, 19 | 34, 35 | None |

Entries show story days. In the six later cases the original learning run had already closed the home thread on attendance. There was no subsequent booking to test after resolution. Removing the first lesson from its origin changed an earlier decision and delayed attendance by 20 or 21 days in those cases. That separate replay allows later learning and a new history.

The earlier answer also produced a counterintuitive delay. With learning on, the researcher contacted the partner before the partner would have returned. The question in response left the date open. They met seven days later than in the corresponding unresolved condition. Even with learning entirely off, the two early-result calendars led to attendance. Getting there sooner is a different question from learning.

## How to read the comparison

1. **A visible test can file a request.** The [ordinary witness rule](../lib/rehearsal/retest-schedule.ts) finds no qualifying verification in these framed conversations. The new [offline filing rule](../lib/rehearsal/resolution-lab.ts) links a spoken proposal for a test to the unique report already seen for that active concern. The proposal alone has no report identifier. The link is an assumption. A private intention, the peer's suggestion or an earlier test cannot file the request.
2. **The original lab decides.** The primary run uses [#33](https://github.com/Danroversi1/Studio/pull/33) directly. A one-in-five refusal takes one or two days. Otherwise the comparison takes two to five days and one in four is incomplete. Delivery adds zero to two days. The conditional forks share the original channels and do not reroll the subject. The incomplete and silent histories have different evidence and identical behavior.
3. **A usable reply closes only the specific comparison.** This is an authored assumption about a narrow task. One matched pair cannot settle the broader question. The researcher alone gets a receipt. The [agenda replay](../lib/rehearsal/resolution-world.ts) preserves every step through that day and removes the finished task from competition the next morning. Home then won every remaining day. The existing rule requiring a named partner could finally permit a call. No new partner, appointment or work deadline was supplied.
4. **The sender can learn from a visible return.** V10 treats having to reopen an agreement as a cost. This authored judgment remains unchanged. The original private setback still delays the partner's return. The four-way tie behind the partner's new tactic in [v10](emergence-cancellations.md) also limits how much we can infer from a choice of words. A question supplies no proof of distrust.
5. **Check the same booking.** The [replays](../lib/rehearsal/resolution-replay.ts) suppress cancellation costs only after delivery, suppress them locally on the first due day, and omit the specific active lesson independently. In calendars 3 and 4 all retained the same booking and partner decision. Both people arrived in every replay. The existing decision rule can use that cost only against a rival priority. It has no further work to do once home is the sole active goal. One kept evening closes this thread, so sustained protection across several evenings remains untested.

## Registered score

**All four conditions scored 0/8, with six required per condition.** The [unrated scans](../benchmarks/learning-emergence-v11.control.json) each opened the gate. The seeded and conclusive conditions had 14, 26 and 30 supported positive initiator leads below 0.25, 0.40 and 0.60. Inconclusive and no reply had 16, 40 and 64. No responder lead was supported. There was no qualifying reversal of a unique tactic at the same opportunity followed by a changed two-way home exchange. The [paired report](../benchmarks/learning-emergence-v11.paired.json) keeps delay, protection and attendance separate. Count one verified delay in every calendar and one verified protection change in six seeded calendars, six conclusive calendars, and all calendars with the work still open. The four conditions have no pooled vote.

Conversation counts are per calendar. The [role-level traces](../benchmarks/learning-emergence-v11.reasons.json) give one-based indices for both arms. Negotiating and attending a reserved evening add no conversations.

| Condition | Home days 1–30 / 31–60, learning on | Home days 1–30 / 31–60, off | Research days 1–30 / 31–60, either |
| --- | --- | --- | --- |
| Early usable reply | 3 / 0 | 2 / 0 | 1 / 0 |
| Later usable reply | 2 / 0 | 4 / 0 or 4 / 1 | 2 / 0 |
| Inconclusive or no reply | 2 / 0 | 4 / 3 | 2 / 1 |

## Reproduce

Run the public tests with synthetic inputs and anonymous outputs.

```sh
node --import tsx --test tests/unit/resolution-*.test.ts
```

For private replay, use the original frozen file from #55 outside Git. The fingerprint command imports no simulation. Run the scan first.

```sh
node --import tsx scripts/resolution-fingerprint.ts < "$OPENING" | diff - benchmarks/learning-emergence-v11.json
npm run --silent benchmark:resolution -- scan --json < "$OPENING"
npm run --silent benchmark:resolution -- score --json < "$OPENING"
npm run --silent benchmark:resolution -- score --reasons < "$OPENING"
```

Omit the flag to see the tables. The scoring command repeats every control first and stops each ineligible condition. Exit 0 indicates a completed scan or passing primary score, 1 a measured failure and 2 invalid input or blocked primary scoring. No service access is needed.
