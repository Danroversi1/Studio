# Round 53: passed, 9 of 9 gates. Whatever Johnny wants, he learns to tell Marie on the first day

Until now the day Johnny tells Marie was set by us. Here he decides it himself, day by day, from what he could know. Round 52's world became an environment (`sims/world_env.py`): `World(start).step(players)`. Without players it is round 52 draw for draw, which a test checks.

**How he learns.** A policy with 14 weights: a leaning for each of four people, one more when they ask, and one for each thing he knows (the day, what he carries, how often Marie said no, how often his work was used, whether he told Marie, whether it is on air). The weights are found with the noisy cross-entropy method ([de Boer et al. 2005](https://doi.org/10.1007/s10479-005-5724-z), [Szita and Lőrincz 2006](https://doi.org/10.1162/neco.2006.18.12.2936)), in `trainloop/learn.py`. 120 couples to practise on, 60 to pick the best weights, and 600 others to be scored on. No couple is in two of these.

He was trained three times, wanting one thing each time, so that nobody had to weigh one against another.

| Claim | Result, 95% interval | |
| --- | ---: | --- |
| Wants good evenings: at least 7 points a night better for Marie than our rules | +11.1 [10.3, 11.9] | pass |
| Wants his work used: at least 25 more in 100 used | +39.4 [38.0, 40.8] | pass |
| Wants peace: carries at least 35% less of the blow | +55.5 [53.3, 57.6] | pass |
| Each of the three tells Marie by day 3 | day 1 in all 600 stories | pass, three gates |
| Wants his work used: tells the Newscaster in at most 5 of 100 | 0 | pass |
| At most 1 point worse than "tell Marie and Ilya on sight and nobody else" | 0.0 | pass |
| Learning only for work costs Marie less than 1 point | −0.01 [−0.02, 0.00] | pass |

**What it adds, and what it doesn't.** The learned policies end up at a rule one can say in a sentence: tell Marie and Ilya, not the Newscaster. They don't beat that rule. The learning curves are flat after two or three generations, so this decision is easy for the method. The result is what silence costs, not a clever policy. It also matches the director's choice of whom Johnny is open with, and nobody told the learner about that.

**So why would he keep silent?** Not because it serves him, under any of these three wants. In this world his silence needs another reason: that he expects telling to go badly. Round 54 takes that up.

## Where each conclusion flips

The weights were learned with our numbers and then tried in worlds with other numbers.

| Finding | Assumed number (ours) | Where it changes |
| --- | --- | --- |
| How much each want gains | Weight of the crash (30) | At 10 all three gains fall below their marks (+3.4, +9, +23). At 100 the work gain does (+16) |
| The same | His share of the responsibility (0.5) | At 0.25 the first two fall below (+6.3, +20), the third is unclear |
| Marie on day 1, wanting work | Weight of the crash | Day 13 at 10 |
| Not the Newscaster | Weight of the crash, his share | Tells them in 45 of 100 at weight 100, 9 of 100 at a full share |

**Limits.**
- Telling has no lasting way to go wrong here. Marie is hurt by it, but she doesn't leave and doesn't tell anyone. A learner in this world can't find a reason for silence that we didn't build in.
- He practised on 120 crashes. That finds what works in this world. It is no picture of how a man finds out.
- Armand, Jacques and the Newscaster still follow rules.
- We practised on 180 other couples first and wrote the gates knowing roughly what to expect.
