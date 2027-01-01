# Round 83: can the learner learn to listen?

**Passed, 104 of 104 marks**, on 600 new worlds (111800 to 112399). Repeated from scratch with the same result (2c11cf30f11926d8). A test of the learning method with invented numbers. It says nothing about Armand.

**Result.** The new learner finds almost all that a weak signal is worth, whichever way it points, in four of four starts. It leaves noise alone.

| Per 1,000 findings, starts 0 to 3 | Best plan | New learner | Round 82's search |
| --- | --- | --- | --- |
| Gain from real reports | 3.90 | 3.90, 4.02, 3.92, 3.90 | 0.74, 0.00, 0.00, 0.78 |
| Same, belief turned round | 3.90 | the same | not run |
| Gain from noise | 0 | 0.00, -0.11, 0.00, 0.00 | not run |
| Gain with at most 60 wrong uses | 2.72 with one cut-off | 3.24, 3.38, 3.25, 3.23 | not run |

- A gain of 4.02 is more than the best plan's 3.90 because the learner without reports was 0.17 short of its own best plan in that start. Its return with reports, 841.86, is just under the best, 841.90.
- With the strict mandate he does better than any plan with one cut-off, by mixing two. Wrong uses were 59.7 to 59.8, and the price of a wrong use came out at 0.16 to 0.18.
- With half or twice as much chance in his choices the gains stay the same.

**What it means for round 82.** The old search fails this test in all four starts. Here the use of the signal is known to exist, so the fault was in the search. It had 200 practice worlds and a simpler setting than in round 82, so its numbers here don't carry over exactly.

**Why the new one works.** The old search judged whole years by one total and moved 39 weights at once. The new one asks of every finding what each choice would have brought, by trying them at random. It compares the tries of the same finding, which removes most of the luck. Learning takes seconds per policy where the search took minutes.

**Limits.**

- In this test each finding stands alone. In the full lab a choice also changes later days. The learner ignores that, except where it shows in the same finding's result. Round 84 tests it there.
- The scale of his weights isn't learned. It is set so that the largest is 1,000, which makes his own chance matter little.
- It learns straight-line values over 11 inputs and four products with belief. A use of a signal that needs another shape would be missed.
- It learns from random tries in a simulator, where bad tries cost nothing. This is how we find a policy. It isn't a story of how Armand comes to learn it.
- Rounds 69 to 81 that say a learned Armand ignores something used the old kind of search. They may have missed weak effects.

Next: round 84, round 82's design and marks once more on new worlds with this learner.

Seeds: 110000 to 110599 trying, 110600 to 111799 practice, 111800 to 112399 scored.
