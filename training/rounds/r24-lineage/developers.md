# Round 24 inside the loop: exact match

The original round 24 engine, unmodified, now runs through this loop. Trained on the 300 even histories and scored on the 300 odd ones, it returns the published totals.

| Policy | Value per opportunity, here | Published | Repeat / switch / rest |
| --- | ---: | ---: | --- |
| Full reader | 0.359715 | 0.359715 | 14,907 / 11,179 / 5,829 |
| Always repeat | 0.342627 | 0.342627 | 31,915 / 0 / 0 |
| Without the closing cues | 0.382154 | 0.382154 | 14,945 / 10,784 / 6,186 |

The loop marks the round as failed, which is also what round 24 found: hiding how the evening ended made Johnny's choices better. This is a replay of known results, not new evidence, so it changes no score on the scorecard.

The trained shared policy is saved in `checkpoints/r24-lineage.json` with the 300 histories it saw. Later rounds can start from it, and cannot be scored on those histories.

**What the archive covers.** The gaps below were later filled from other archives: see `lineage/README.md`. Its 245 checksums match, and its own round 24 scripts and 13 tests pass on CPython 3.12.3 and NumPy 2.3.5.

| Rounds | In the archive |
| --- | --- |
| 18 to 24 | Code and data. The main studies were rerun and match their saved results. |
| 14 to 17 | Code and data, but each main script stops because a checksum file it needs was left out. Not rerun. |
| 13 | The world code that later rounds import, and its records. No study script. |
| 12 | Call records only. |
| 1 to 11 | Nothing, including the cast's Flight 608 memories. They arrived later in their own archives: see `lineage/README.md`. |

The round 24 table averages over opportunities. The gates here average over histories, so their sizes differ while the comparison is the same.
