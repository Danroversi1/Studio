# Round 32: passed, 19 of 19 gates, on 600 couples nobody had seen

Rounds 27 to 31 all used the same 600 couples: half to learn from, half to score. This round asks whether the findings belong to those couples or carry over to others. Nothing was learned again. What Johnny and Marie knew came from the first couples and was applied to new ones.

**Where the new couples come from.** `sims/new_couples.py` calls the original functions of rounds 12 to 17 in order, for any couple number. As a check, it rebuilt all 600 published couples, and every field matched exactly. The new couples are numbers 51000 to 51599. All 600 are scored, none were dropped.

**What held.** Everything tested. The main numbers, against the earlier rounds:

| Finding | First test | Round 31, new years | Round 32, new couples |
| --- | ---: | ---: | ---: |
| Offers before Marie notices he has changed | about 11 | about 10 | 10.1 |
| The same, if she could see everything | about 4 | about 4 | 4.2 |
| Johnny gains from chances he has not earned | +0.37 [0.04, 0.76] | +0.12 [−0.11, 0.36] | +0.31 [0.07, 0.56] |
| Counting her gain as his own costs him | −0.26 [−0.53, −0.03] | −0.08 [−0.25, 0.07] | −0.22 [−0.40, −0.05] |
| Couples where one miss outweighs one kept offer | 267 of 300 | 267 of 300 | 541 of 600 |

**The two findings about Johnny.** They failed on new years and were registered again here to settle them. They passed. Three cautions:
- They are one finding, not two. When an honest Johnny stops asking, he gives up exactly what the unearned chances were worth to him.
- The effect is small and uneven. It is an average: the median couple shows none.
- It depends on how unreliable he was. If he used to keep one offer in five instead of two, unearned chances cost him as well.

An honest Johnny still gains by asking when he has changed: +0.65 per 100 offers, against +0.86 for one who always asks. Marie goes from −0.07 to +0.49.

**One pass mark was changed before this ran.** Rounds 27 and 31 asked for one miss to outweigh one kept offer in 9 couples of 10, and found 8.9 both times. This round asked for 8 of 10. It found 9.02, so it would also have passed the old mark, just.

**Marie's break-even.** Giving three chances pays her from about a 24% chance that he has changed, 95% interval 3% to 41%. Round 29 said 40% and round 31 said 26%. All three are consistent with that wide interval, so do not quote a single number.

## Where each conclusion flips

| Finding | Assumed number (ours) | Where it changes |
| --- | --- | --- |
| Honesty costs Johnny | Chance he has changed (0.30) | Reversed at 0.25 and below, because Marie then stops believing a Johnny who always asks |
| Marie gains from his honesty | Chance he has changed (0.30) | Holds from 0.10 to 0.70 |
| Marie gains from his honesty | How much he counts her gain (1.0) | No effect at 0.85 or below, holds from 0.90 |
| Unearned chances cost Marie | Cost of a wasted wait (−0.30) | Holds from −0.20, unclear at −0.10, reversed at −0.05 |
| Unearned chances cost Marie | How often he kept offers before (0.40) | Unclear at 0.60, reversed at 0.75 |
| Unearned chances pay Johnny | How often he kept offers before (0.40) | Reversed at 0.20 |
| Remembering helps Marie | Cost of a wasted wait (−0.30) | Unclear at −0.20 and any smaller cost |
| Three leaps pay when he has changed | Cost of a wasted wait (−0.30) | Holds everywhere tested |
| Three leaps pay when he has changed | How often he comes after (0.95) | Unclear at 0.60 |
| Caution hides the change | How often he comes after (0.95) | Holds everywhere tested |

The weakest is that remembering helps Marie. It needs a wasted wait to cost her about as much as we assumed.

**Limits.**
- New couples, same simulated world. They come from the same generator, so this shows that the findings are not an accident of 600 couples. It says nothing about whether the world is right.
- The sensitivity block says "holds" at a care of 0.85 and below, where the difference is exactly zero. Read those as "no effect".

**Next.** Marie learns from her own evenings whether his word is good.
