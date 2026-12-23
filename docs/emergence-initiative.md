# Can the characters reopen a conversation on their own?

**Both pairs came back in month two. Learning changed none of their choices.** The home visitor asked for time five times. The partner proposed a time five times. The pair never confirmed a shared evening. In research, each of the peer's three offers drew a proposed test. Nobody tried another tactic.

The [protocol](../benchmarks/learning-emergence-v7.md), [fingerprint](../benchmarks/learning-emergence-v7.json) and scoring code were committed in [da39d05](https://github.com/Danroversi1/Studio/commit/da39d05fa90beaf161c409548566b91f10dfd68d) before the first control. The offline experiment keeps the [v6](emergence-horizon.md) opening invitations and 60-day agendas. It replaces automatic returns with decisions about reaching out. Live rehearsals are unchanged.

## Two-way conversations per calendar

All eight timing variants gave these counts with learning both on and off. Days 1–30 include one opening invitation per pair. Only exchanges with two visible actions count. Attendance is measured separately.

| Pair | Days 1–30 | Days 31–60 | Self-initiated follow-ups over 60 days | Gap between conversations |
| --- | ---: | ---: | ---: | ---: |
| Home | 3 | 2 | 4 | 12 days |
| Research | 2 | 1 | 2 | 24 days |
| Total | 5 | 3 | 6 | |

For example, in calendar 1 the home visitor reached out on day 13, twelve days after receiving a concrete proposal. A proposal eased the immediate pressure. The underlying concern remained active. The same person reached out again on days 25, 37 and 49. The [anonymous log](../benchmarks/learning-emergence-v7.reasons.json) records why each follow-up happened.

Either person could start a conversation if their winning concern named the other person. In this opening the central character's winning goal never named either partner on the days evaluated. All six follow-ups came from the other two characters. There were no private pauses, blocked crossings or demonstrated cases of learned avoidance. The [follow-up check](../scripts/initiative-followups.ts) verifies the saved comparison before counting these goals, acts and outcomes by role.

## The learning test failed, 0 of 4 histories

The [control scan](../benchmarks/learning-emergence-v7.control.json) found 40 decisions backed by earlier evidence across the eight calendars. Of these, 16 of 16 initiations and 16 of 24 responses had a positive lead below 0.40. That opened the gate. The calendars represent one opening, four dated histories and two sequences when dates are removed. Three dated histories had to pass. Each duplicate had to agree.

The [paired comparison](../benchmarks/learning-emergence-v7.paired.json) recorded seven preference updates per calendar. Naming a test reinforced the peer's approach three times. Four renewed requests weakened the home responder's preference for proposing a time. No update changed a move, attendance or a later evening. No supported decision followed experience of two different tactics in the same role and concern. The recorded alternatives expired the day after the opening. Neither pair met on that day, and no stress lapse supplied an alternative.

The same 0.25 limit per lesson and 0.40 rolling 30-day budget apply. A strict pass still requires a change from a unique winner to a different unique winner and a changed home exchange on a later day. Removing the local preference and separately removing one lesson must each restore the control choice and evening. A missed call or an extra meeting earns no point.

## Limits

The intervals emerged from repeated conditions. They show how easily the same scene can recur even without scheduled returns. The opening supplies no new reports in month two. Its three temperament thresholds are proxies for willingness to initiate. The export can include defaults and cannot establish individual approval of each threshold. The pressure weights are experimental assumptions. No dated personal deadlines were available. Synthetic tests cover deadlines, unanswered questions, competing priorities and a prior setback that delays a call until either replay removes its effect. A private hesitation gives the partner no evidence of silence.

## Reproduce

Run the public tests without any private inputs.

```sh
node --import tsx --test tests/unit/initiative*.test.ts
```

For an authorized local replay, set `OPENING` to the original file from #55 outside Git. The commands require no provider, scheduler or database access.

```sh
node --import tsx scripts/initiative-fingerprint.ts < "$OPENING" | diff - benchmarks/learning-emergence-v7.json
npm run --silent benchmark:initiative -- scan --json < "$OPENING"
npm run --silent benchmark:initiative -- score --json < "$OPENING"
npm run --silent benchmark:initiative -- score --reasons < "$OPENING"
node --import tsx scripts/initiative-followups.ts < "$OPENING"
```

Omit `--json` for tables. A completed scan exits 0. Both score commands rerun the gate and exit 0 for a pass, 1 for the measured failure here or 2 for blocked or invalid scoring. The final diagnostic is separate from the registered verdict.
