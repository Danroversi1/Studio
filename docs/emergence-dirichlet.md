# Can a single evening leave room to change?

**The control gate opened. The paired test failed 0 of 4, with 3 required.** Learning changed the scores in all 40 decisions with earlier evidence. It changed no performed action, later home exchange or attendance. No switch depended on a tie. There was no changed decision to test for a helpful, harmful or mistaken lesson.

The [protocol](../benchmarks/learning-emergence-v4.md) and [fingerprint](../benchmarks/learning-emergence-v4.json) were committed in a69b279 before running any v4 controls. The only experimental change from [v3](emergence-outcomes.md) was one starting count for each allowed move. Both the learning and control arms used that prior. The caps stayed at 0.25 per observation and 0.40 total absolute change per person and concern over 30 days.

## What the gate measured

All eight calendars matched the original v3 controls for dated actions, observations, attendance, cues and eligible choices. Delaying the report created no additional interaction histories. The eight calendars produced four dated histories, two copies each, with three orderings when dates were removed. They share one opening.

| Role | With earlier evidence | Smallest v3 lead | Smallest v4 lead | Below 0.25 | Below 0.40 | Below 0.60 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Initiator | 24 | 0.500 | 0.167 | 8 | 24 | 24 |
| Responder | 16 | 0.667 | 0.286 | 0 | 16 | 16 |

The [control scan](../benchmarks/learning-emergence-v4.control.json) counts each opportunity across the eight calendars. The [paired comparison](../benchmarks/learning-emergence-v4.paired.json) scores a dated history once and requires agreement across copies. The threshold is 70% rounded up. A qualifying decision needs unique winners, a changed exchange at home on a later date and two independent replays restoring both the original choice and that exchange.

## What the characters experienced

Every calendar produced the same five decisions with relevant earlier evidence. Three research offers gained ground after a peer named a test. Naming a test provided a method to try. It established no independent result. At home, a renewed request weakened the responder's preference for proposing a date twice. A proposal alone earned no credit. No reciprocal booking was reached.

| Earlier observation | Decision | Original lead | Lead after learning |
| --- | --- | ---: | ---: |
| One test named | Repeat offer | 0.167 | 0.417 |
| Two tests named | Repeat offer | 0.286 | 0.686 |
| Three tests named | Repeat offer | 0.375 | 0.775 |
| One renewed request | Propose a date | 0.286 | 0.183 |
| Two renewed requests | Propose a date | 0.375 | 0.169 |

The cap gives an upper bound. The smallest lead was reinforced. The closest challenge came at home, where two earlier setbacks reduced a lead of 0.375 by 0.20625. The next setback arrived too late to affect another choice.

In every supported decision the person had tried only one move with this partner in this role and concern. The four unused moves had equal counts and no outcomes. Even if a large setback displaced the favorite, the first switch would depend on a tie. A synthetic test exercises such a switch and verifies both replays restore the original action. It earns zero points.

For a future test, hold the same sequence of validated proposals fixed in both arms. Count how often someone actually tries two different tactics under comparable circumstances, then check whether an earlier outcome changes a later choice. Exclude any switch explained solely by a new proposal. Keep the caps and the two replays.

## Reproduction

Public tests use synthetic actors and the aggregate files.

```sh
node --import tsx --test tests/unit/dirichlet.test.ts
```

An authorized reviewer with the original private opening from #55 can reproduce the two stages offline. Set OPENING to the local path and keep the input outside the repository.

```sh
node --import tsx scripts/dirichlet-fingerprint.ts < "$OPENING" | diff - benchmarks/learning-emergence-v4.json
npm run --silent benchmark:dirichlet -- scan --json < "$OPENING"
npm run --silent benchmark:dirichlet -- score --json < "$OPENING"
```

The scan exits 0 on a completed measurement. Scoring checks the registration and repeats the gate before learning. Exit 0 means pass, 1 means a measured failure as recorded here, and 2 means blocked or invalid input. Omit `--json` for tables.

This is a zero-cost offline experiment. It leaves the daily engine, its film setting and earlier registrations unchanged.
