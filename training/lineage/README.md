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
| 12 | Ordinary phone calls: who dials, and what a shared joke does later | Matches |
| 13 | Evenings at home, and which memory changes a choice | Matches |
| 14 | Whether each can read the other's feelings from small signs | Main study matches; its analysis scripts are missing |
| 15 | What a partner's visible joy adds to an evening | Main study matches; its analysis scripts are missing |
| 16 | When Marie says what she felt, and when she protects him | Main study matches; its analysis scripts are missing |
| 17 | Remembering an evening the other saw differently | Main study matches; its analysis scripts are missing |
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

## Rounds 12 to 17

The study scripts and original checksum files arrived on December 25, 2026. Every file received matches its round's own manifest. All 15 scripts ran unmodified and their checks passed.

The saved outputs of these rounds were mostly not included, so the scripts wrote them again. All 33 rebuilt files match the original manifests byte for byte. Outputs we already had were compared, never overwritten.

One check was narrower than the original. The registration notes for rounds 12, 13 and 14 were not included, so their lines were left out of the checksum lists the scripts read. The code and data lines stayed.

## Still missing

- The analysis and test scripts for rounds 14 to 17. Their simulations reproduce, but the summary figures in their reports were not recomputed.
- The written notes and reports for rounds 12 to 17. Nothing depends on them to run.

## New couples

`sims/new_couples.py` makes couples nobody has seen, by running the original functions of rounds 12 to 17 in order. It rebuilt all 600 published couples with every field equal on December 25, 2026, and `tests/test_new_couples.py` repeats this for every 25th one where the private files are present.

- 41000 to 41599: the first couples.
- 42000 to 42599: used by a round 12 check.
- 51000 to 51599: rounds 32 and 33. One more round may use them.
- 52000 to 52599: round 34.
- 53000 to 53599: round 35.
- 54000 to 54599: round 36.
- 55000 to 55599: round 37.
- 56000 to 56599: round 38.
- 57000 to 57599: round 41.
- 58000 to 58599: round 42.
- 59000 to 59599: round 46.
- 60000 to 60599: round 39 (working pairs in our own simulator, not couples).
- 61000 to 61599: round 40 (chains of three tellers, also our own simulator).
- 62000 to 62599: round 43, in its own small simulator.
- 63000 to 63599: round 44, in its own small simulator.
- 64000 to 64599: round 45, in its own small simulator.
- 65000 to 65599: round 47, in its own small simulator.
- 66000 to 66599: round 48. New couples, and the work beside them.
- 67000 to 67599: the check against real cases, in our own small simulator.
- 68000 to 68599: round 49, in its own small simulator.
- 69000 to 69599: round 50, in its own small simulator.
- 70000 to 70599: round 51, in its own small simulator.
- 71000 to 71599: round 52. New couples, and the work beside them.
- 72000 to 72179: round 53, to practise on. 72200 to 72799: round 53, scored.
- 73000 to 73179: round 54, to practise on. 73200 to 73799: round 54, scored.
- 74000 to 74179: round 55, to measure which numbers matter. 74200 to 74799: round 55, scored.
- 75000 to 75179: round 56, to practise on. 75200 to 75799: round 56, scored.
- 76000 to 76179: round 57, to practise on. 76200 to 76799: round 57, scored.
- 77000 to 77599: round 58, scored. Nothing was learned.
- 78000 to 78299: round 59, to practise on. 78400 to 78999: round 59, scored.
- 79000 to 79299: round 60, to practise on. 79400 to 79999: round 60, scored.
- 80000 to 80599: round 61, scored. Nothing was learned.
- 81000 to 81239: round 62, to practise on. 81400 to 81999: round 62, scored.
- 82000 to 82599: round 63, scored. Nothing was learned.
- 83000 to 84199: round 64, scored. Nothing was learned.
- 84200 to 84799: round 65, scored. Nothing was learned beforehand.
- 84800 to 85399: round 66, scored. Nothing was learned beforehand.
- 85400 to 86599: round 67, scored. The two pushes were fitted on 90000 to 90599.
- 86600 to 87199: round 68, scored. Nothing was learned beforehand.
- 87200 to 87649: round 69, practice and check. Never scored.
- 87800 to 88399: round 69, scored.
- 88400 to 89599: round 70, scored. The policies are round 69's.
- 91000 to 92199: round 71, scored.
- 92200 to 92649: round 72, practice and check. Never scored.
- 92700 to 93299: round 72, scored.
- 93300 to 94499: round 73, scored. Nothing was learned beforehand.
- 94500 to 94799: round 74, practice. Never scored.
- 94900 to 95299: round 74, scored.
- 95300 to 96499: round 75, scored. Nothing was learned beforehand.
- 96500 to 96799: round 76, practice. Never scored.
- 96900 to 97499: round 76, scored.
- 97500 to 98699: round 77, scored. Nothing was learned beforehand.
- 98700 to 99899: round 78, scored, its costs void by a mistake in the ledger. 99900 to 100099: kept back, never used.
- 100100 to 101299: round 79, scored. Nothing was learned beforehand.
- 101300 to 102899: round 80, scored. Nothing was learned beforehand.
- 102900 to 103499: round 81, practice and selection. Never scored.
- 103500 to 104699: round 81, scored. 104700 and 104701: its rehearsal.
- 104702 to 105301: round 82, practice and selection. Never scored.
- 105302 to 106901: round 82, scored. 106902 and 106903: kept for its rehearsal, not used.
- 109106 to 109905: round 82, the trial before registration. Thrown away.
- 106904 to 109105: kept for the round on the crash and the public's mood.
- 110000 to 110599: used to try out round 83's learner. 110600 to 111799: round 83, practice. Never scored.
- 111800 to 112399: round 83, scored.
- 112400 to 112999: round 84, practice. Never scored.
- 113000 to 114599: round 84, scored. 114600 and 114601: its rehearsal.
- 114602 to 114801: round 85, scored. 114802 to 115001: round 88, scored (87 was registered with a setting that cannot run, and never ran). 115086 and 115087: its rehearsal. 115002 and 115003: round 85's rehearsal.
- 115004 to 115006: used while building round 86. 115044 and 115045: its rehearsal. 115007 to 115043: free.
- 115046 to 115085: round 86, scored. Each is one start of the learner.
- 115088 to 115287: round 89, scored. 115288 and 115289: its rehearsal. 110000 to 110419: also used to try out the corrected agent lab and `what_he_signed.py`.
- 115290 to 115489: round 90, scored. 115490 and 115491: its rehearsal. 110000 to 110199 and 110500 to 110599: its trials.
- 115492 to 115691: round 91, scored. 115692 and 115693: its rehearsal. 110600 to 110999: its trials.
- 115694 to 115893: round 92, scored. 115894 and 115895: its rehearsal. 111000 to 111499: its trials.
- 115896 to 116295: round 93, scored. 116296 and 116297: its rehearsal. 111500 to 111999: its trials.
- 116298 to 116597: round 94, scored. 116598 and 116599: its rehearsal. 112000 to 112599: also used for its trials.
- 116600 to 116999: round 95, scored. 117000 and 117001: its rehearsal. 112600 to 112999: also used for its trials.
- 117002 to 117601: round 97, scored. 117602 and 117603: its rehearsal. 113000 to 113599: also used for its trials.
- 117604 to 118203: round 98, scored. 118204 and 118205: its rehearsal. 113600 to 114199: also used for its trials.
- 118206 to 118805: round 99, scored. 118806 and 118807: its rehearsal. 114200 to 114799: also used for its trials.
- 118808 to 119407: round 110, scored. 119408 and 119409: its rehearsal. 114200 to 114999: also used for its trials.
- 119410 to 119909: round 111, scored. 119910 and 119911: its rehearsal. 110000 to 110599: also used for its trials.
- 128000 to 128999: round 112, scored. 129000 and 129001: its rehearsal. 110000 to 110999: also used for its trials.
- 129002 to 130001: round 113, scored. 130002 and 130003: its rehearsal. 110000 to 110999: also used for its trials.
- 130004 to 131003: round 114, scored. 131004 and 131005: its rehearsal. 110000 to 110999: also used for its trials.
- 131006 to 132005: round 115, scored. 132006 and 132007: its rehearsal. 110000 to 110999: also used for its trials.
- 132008 to 133009: set aside for round 116, which stopped in its rehearsal and never ran. Not used.
- 133010 to 134009: round 117, scored. 134010 and 134011: its rehearsal. 110000 to 110999: also used for its trials.
- 134012 to 134611: round 118, scored. 134612 and 134613: its rehearsal. 110000 to 110799: also used for its trials.
- 134614 to 135213: round 119, scored. 135214 and 135215: its rehearsal. 110000 to 110999: also used for its trials.
- 135216 to 136215: round 120, scored. 136216 and 136217: its rehearsal. 110000 to 110999: also used for its trials.
- 136218 to 136817: round 121, scored. 136818 and 136819: its rehearsal. 110000 to 110599: also used for its trials.
- 136820 to 137419: round 122, scored. 137420 and 137421: its rehearsal. 110000 to 110599: also used for its trials.
- 137422 to 138021: round 123, scored. 138022 and 138023: its rehearsal. 110000 to 110599: also used for its trials.
- 138024 to 138623: round 124, scored. 138624 and 138625: its rehearsal. 110000 to 110599: also used for its trials.
- 138626 to 139025: round 125, scored. 139026 and 139027: its rehearsal. 110000 to 110599: also used for its trials.
- 139028 to 139327: round 126, scored. 139328 and 139329: its rehearsal. 110000 to 110299: also used for its trials.
- 139330 to 139529: round 127, scored. 139530 and 139531: its rehearsal. 110000 to 110299: also used for its trials.
- 139532 to 139731: round 128, scored. 139732 and 139733: its rehearsal. 110000 to 110199: also used for its trials.
- 139734 to 139933: round 129, scored. 139934 and 139935: its rehearsal. 110000 to 110199: also used for its trials.
- 139936 to 140135: round 130, scored. 140136 and 140137: its rehearsal. 110000 to 110119: also used for its trials.
- 140138 to 140237: round 131, scored. 140238 and 140239: its rehearsal. 110000 to 110047: also used for its trials.
- 140240 to 140339: round 132, scored. 140340 and 140341: its rehearsal. 110000 to 110031: also used for its trials.
- 140342 to 140441: round 133, scored. 140442 and 140443: its rehearsal. 110000 to 110031: also used for its trials.
- 140444 to 140543: round 134, scored. 140544 and 140545: its rehearsal. 110000 to 110023: also used for its trials.
- 140546 to 140593: round 135, scored. 140594 to 140645: not used. 140646 and 140647: its rehearsal. 110000 to 110007: also used for its trials.
- 140648 to 140687: round 136, scored. 140688 to 140747: not used. 140748 and 140749: its rehearsal. 110000 to 110013: also used for its trials.
- 120000 to 127999: kept for the rounds on Johnny's memories (100 to 109).
- 90000 to 90599: used to try out the builder. Do not score them.

## A remembered past

Rounds 101 to 109, `sims/formative.py`. Experiment 1, on recall by meaning, uses private text and was only tried out, so there is no round 100.

- 120000 to 121799: rounds 101 to 109, scored, 200 each in that order. 127990 and 127991: their rehearsal.
- 121800 to 126999: free.
- 127000 to 127399: two trials before registration, on which the pass marks were set. Never score them.
