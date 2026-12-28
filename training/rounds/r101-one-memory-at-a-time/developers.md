# Round 101: one memory at a time

**Failed, 4 of 5.** The four marks on clean recall passed. The failure is what poor recall does.

| | Fitting memory comes back 9 times in 10 | As poor as experiment 1 |
| --- | --- | --- |
| Shift in his chances where a memory fits | 5.0 points | 2.0 |
| Shift everywhere else | 0.06 | 0.55 (mark 0.5) |
| Choices that all ten change in a life | 4.5 in 100 | 10.2 in 100 |

- **Each memory changes 6 to 8 choices in 100 where it fits**, against 0.8 if memories come back at random.
- **Poor recall more than doubles the influence of the past and puts it in the wrong places.** Restraint matters as much as finding the right memory.
- At a cap of 0.05 the effect is under GPT's mark of 2 points.

**Experiment 1, tried out and not scored.** 45 written moments, 30 that fit a memory and 15 that fit none, with a small sentence model that runs offline. The fitting memory came first in 2 to 12 of 30, depending on what was compared (chance: 3), and in the top three in up to 23. No threshold told fitting moments from ordinary ones: the best version was right in 49 of 100, and answering "nothing" every time gets 45. The author of the moments also labelled them. The "poor recall" setting here is a rough reading of this, not a fit.

**Built in.** That a memory acts in moments like it, that a changed lesson acts at once, and which act each lesson leans to. One reader coded the leanings and nobody has checked them blind.

**Limits.** Every number is assumed, above all the most a memory can add (0.15) and how often a fitting moment brings it back (1 in 2). `sims/formative.py`, seeds 120000 to 120199. Pass marks were set after two throwaway trials (127000 to 127399), so a pass says the effect repeats on new stories, not that it was in doubt. Outside canon.
