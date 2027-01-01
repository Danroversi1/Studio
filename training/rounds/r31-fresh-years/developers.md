# Round 31: failed, 16 of 19 gates passed. Two findings about Johnny did not repeat

Rounds 27 to 30 all scored the same 300 histories, and each was designed from the last. A review pointed out that this invites fooling ourselves. Here the same gates run on new years for the same 300 held-out couples, using what was learned before, unchanged.

**What held.** All of round 28, including the delay: about 10 offers to notice, against 4 if Marie could see everything. All three gates kept from round 29. That unearned chances cost Marie, and that she gains when his asking means something.

**What did not.**

| Finding | First test | Fresh years |
| --- | ---: | ---: |
| Johnny gains from chances he has not earned | +0.37 [0.04, 0.76] | +0.12 [−0.11, 0.36] |
| Counting her gain as his own costs him | −0.26 [−0.53, −0.03] | −0.08 [−0.25, 0.07] |
| One miss outweighs one kept offer, in 270 of 300 histories | 267 | 267 |

The first two were noticed on the old histories and only then tested there. Treat both as unproven. The third is the same near miss as in round 27: the average effect is clear, +2.68 [2.45, 2.90], and the count again fell three short. Different histories fell short each time; only 5 did so in both.

Marie's break-even for giving three chances was 40% on the old years and is 26% on these. Quote it as a range.

## Where each conclusion flips

One assumed number changes at a time. "Unclear" means the interval includes zero.

| Finding | Assumed number (ours) | Where it changes |
| --- | --- | --- |
| Honesty and Johnny's gain | Chance he has changed (0.30) | Up to 0.25 honesty pays him. From 0.30 it is unclear |
| Marie gains from his honesty | Chance he has changed (0.30) | Holds from 0.10 to 0.70 |
| Marie gains from his honesty | How much he counts her gain (1.0) | No effect at 0.85 or below, holds from 0.90 |
| Unearned chances cost Marie | Cost of a wasted wait (−0.30) | Holds from −0.20, unclear at −0.10, reversed at −0.05 |
| Unearned chances cost Marie | How often he kept offers before (0.40) | Unclear from 0.60 |
| Unearned chances pay Johnny | How often he kept offers before (0.40) | Reversed at 0.20, holds from 0.60 |
| Remembering helps Marie | Cost of a wasted wait (−0.30) | Unclear at −0.10 and below that cost |
| Three leaps pay when he has changed | Wait cost, and how often he comes after (0.95) | Holds everywhere tested |
| Caution hides the change | How often he comes after (0.95) | Holds everywhere tested |

The most fragile is Johnny's care. He has to value her gain at about 88% of his own before he stops asking.

**Limits.**
- New years, not new couples. The code that made the couples was missing when this ran, and all 600 have been used. It has since arrived: see `lineage/README.md`.
- In the care sweep the saved file says "holds" at 0.85 and below, where the difference is exactly zero. Read those as "no effect".
- What Marie learned in round 27 about kept and missed offers was not relearned for each changed number.

**Rules added to the loop.** A new round cannot register without a sensitivity block, and a set of histories can serve three rounds at most.

**Next.** Marie learns from her own evenings whether his word is good, on another fresh set of years.

**Update from round 32.** On 600 new couples both findings about Johnny appeared again. See `../r32-new-couples/developers.md`.
