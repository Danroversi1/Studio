# Every round so far

Rounds 1 to 24 ran in ChatGPT. Their archives are private, so this table records only what each one studied and whether it still runs. Rounds 25 onward are in `rounds/`.

| Round | What it studied | Rerun here |
| --- | --- | --- |
| Flight 608 memories | 126 authored episodes, 17 characters | Matches |
| 1 | Which contact each character turns to, and what a public citation changes | Matches |
| 2 | Shorter learning windows; what a format notice teaches | Matches |
| 3 | First moves; when recall finds the episode but not the detail | Matches |
| 4 | Call timing, with a reversed index corrected by its authors | Matches |
| 5 | When a relationship changes, over eight days | Matches |
| 6 | Silence compared with refusal | Matches |
| 7 | A paid second chance; who heard which version of a proposal | Matches |
| 8 | Quiet weeks: together, alone or resting | Matches |
| 9 | Workload at home, and whether Johnny returns to a subject | Matches |
| 10 | When to share good news | Matches |
| 11 | Noticing a silence and reaching out | Matches |
| 12 | | Records only, no code |
| 13 | | World code and records, no study script |
| 14 to 17 | | Stops: `freeze.sha256`, `locked.sha256` or `input.sha256` was left out |
| 18 to 23 | | Main studies match |
| 24 | Repair after a missed evening | Matches, and runs inside this loop as `r24-lineage` |

"Matches" means the archive's own verifier passed, unmodified, on CPython 3.12 with no network. It recomputes the saved results. It does not show that the assumptions behind them are right. For rounds 1 to 11 the optional viewer checks, the comparison with Studio's own TypeScript in round 6, and the archived Git histories were not checked. Round 8 asks for Node 24 and passed on Node 22.

## The memories

`python3 -m trainloop.memories` rebuilds all 17 memories exactly and finds no episode in a memory before that character received it. It also repeats the original recall test.

| Test | Result | Its own goal |
| --- | ---: | ---: |
| Right episode first | 22 of 27 | 21 |
| Right episode in the top three | 24 of 27 | 25 |

- **It missed its goal by one question.** The scorecard therefore stays at 0 for memory by meaning. This search matches words and letter groups, and the Studio engine does not use it.
- **The characters did not learn to predict.** Over the nine named characters the forecast error is 0.255, against 0.250 for always guessing even odds.
- **Every episode was written, not lived.** They are study assumptions on one branch of the story, not canon.
- **The test questions are now used up.** They can catch a regression. A new claim about recall needs new questions.

## Still missing

The study scripts for rounds 12 and 13, and the checksum files for rounds 14 to 17. We did not recreate the checksum files: they were the original proof that nothing changed after registration, so new ones would prove nothing.
