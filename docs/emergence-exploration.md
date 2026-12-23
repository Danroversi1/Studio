# What changed when the characters tried another tactic?

**V5 failed the strict test, 0 of 8 dated histories with 6 required.** In four histories a researcher switched from suggesting a test to asking for detail. The earlier exchange broke a tie. No later exchange at home or attendance record changed.

The [protocol](../benchmarks/learning-emergence-v5.md), [registration](../benchmarks/learning-emergence-v5.json), [four synthetic readings](../benchmarks/learning-emergence-v5.proposals.json) and pressure rule were committed in 1e0cb92 before the first control. This offline experiment shares the original opening, 30-day horizon, meeting windows, rewards, Dirichlet prior and 0.25 / 0.40 limits with [v4](emergence-dirichlet.md). The four readings are authored test records. They contain no film data or live model output.

## The exchange

In histories 3–6 the visitor offered help and the responder suggested a test. The next day's fixed readings led the visitor to challenge the method and the responder to ask for detail. Both arms performed those same moves. The visitor's renewed challenge counted as a setback for the responder's earlier suggestion. This is a modeled interpretation. It establishes nothing about the validity of the proposed test.

At the next free encounter the responder had tried each tactic once. Both began at 2/7. The setback reduced the score for suggesting a test by 0.1125. The learning arm asked for detail again. The control broke its tie in favor of suggesting a test. Withholding the preference or removing that one credit restored the control response. The prior tie disqualifies this otherwise attributable change. The final response differed again, by which time the two histories already differed. That repeat supplies no independent proof.

## How much exploration happened?

Across the eight calendars, both arms used the same 24 proposals in the same slots. The remaining eight slots were unavailable. All 24 led to first tries, of which 16 had a recorded consequence. There were 40 nonzero updates across the learning arms, including consequences of ordinary actions. Only performed moves entered history. First tries and lapses were excluded from scored decisions.

No eligible route decision reached the positive part of the stress curve. No pressure lapse occurred in either arm. The synthetic pressure tests separately demonstrate that a witnessed lapse can teach a later choice. They use invented people, compare the draws to the engine helper and check that a blocked return earns no credit. The experiment provides no estimate of the effect of stress lapses on this cast.

## Did the experiment give learning a fair chance?

The [control scan](../benchmarks/learning-emergence-v5.control.json) verified the v4 digest. It found 44 decisions with earlier relevant evidence. Sixteen had a tied lead. The remaining 28 were strictly inside the 0.40 limit, opening the original gate.

| Role | With evidence | Tied | Below 0.25 | Below 0.40 | Below 0.60 | Two tactics tried | Two tried and clear lead under 0.40 | Also a later home opportunity |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Initiator | 24 | 12 | 12 | 12 | 12 | 24 | 12 | 1 |
| Responder | 20 | 4 | 8 | 16 | 16 | 12 | 8 | 0 |

Of the 20 untied choices within the cap with two tried tactics, only one had a later home scene on the calendar. It was a research choice. Research distraction lasts only through that same day. None of the home choices with those prerequisites had a later home exchange. With four encounters, the earliest 2–1 lead is at encounter four.

The [paired results](../benchmarks/learning-emergence-v5.paired.json) contain eight distinct dated interaction histories and six orderings without dates, all from a single opening. Timing can change which proposals get through. Counts below include both roles and exclude first tries from the decision total. Each delay is in days.

| History | Report delay | Research delay | Home delay | Trials | Untied within cap | Different actions | Strict passes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 0 | 0 | 0 | 2 | 3 | 0 | 0 |
| 2 | 0 | 0 | 1 | 3 | 5 | 0 | 0 |
| 3 | 0 | 1 | 0 | 3 | 2 | 2 | 0 |
| 4 | 0 | 1 | 1 | 4 | 4 | 2 | 0 |
| 5 | 1 | 0 | 0 | 4 | 4 | 2 | 0 |
| 6 | 1 | 0 | 1 | 3 | 2 | 2 | 0 |
| 7 | 1 | 1 | 0 | 3 | 5 | 0 | 0 |
| 8 | 1 | 1 | 1 | 2 | 3 | 0 | 0 |

A future registration should first measure whether the characters have another eligible meeting after a clear choice between tried moves. A fifth home opportunity would make this possible. Keep the two causal replays, the caps and the strict threshold fixed. No extra meeting was added to v5.

## Reproduce

The public checks include synthetic examples of the tie, a lapse followed by learning, a missed return and rejection of invalid readings or changed controls.

```sh
node --import tsx --test tests/unit/exploration*.test.ts
```

For an authorized offline replay set OPENING to the original local file from #55. The private opening stays outside the repository.

```sh
node --import tsx scripts/exploration-fingerprint.ts < "$OPENING" | diff - benchmarks/learning-emergence-v5.json
npm run --silent benchmark:exploration -- scan --json < "$OPENING"
npm run --silent benchmark:exploration -- score --json < "$OPENING"
```

Omit `--json` for tables. A completed scan returns 0. Scoring repeats the gate, then returns 0 for a pass, 1 for a measured failure or 2 for blocked or invalid scoring. The saved result returns 1. There are no paid calls, production writes or changes to nightly playback.
