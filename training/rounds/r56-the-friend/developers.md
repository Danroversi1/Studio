# Round 56: passed, 7 of 7 gates. With time, a Newscaster who is also a friend learns to hold the story

Until now the Newscaster put it on air on any day with a fixed chance. Here they choose each day, from what they can know: the day, how long they have held it, whether a rumour is going round, and whether Johnny has told Marie. They want the story out and Johnny to carry little, half and half. What differs is the hurry: either every day the story is out counts, or it only has to be out by day 60.

The method is round 53's: a policy with 5 weights, found by the cross-entropy method on 120 couples, picked on 60, scored on 600 others.

| Claim | Result, 95% interval | |
| --- | ---: | --- |
| In a hurry: Marie hears it on air in at least 45 of 100 | 59.5 [55.7, 63.5] | pass |
| With time it still gets out: at most 3 fewer | 0.0 | pass |
| Marie hears it on air in at least 15 fewer | −29.7 [−33.3, −26.0] | pass |
| Johnny tells her himself in at least 15 more | +29.7 [26.0, 33.3] | pass |
| Johnny carries at least 8% less of the blow | +15.3 [13.9, 16.7] | pass |
| At most 8% more than if it never gets out | 3.3% more [3.1, 3.5] | pass |
| Her evenings are at most 2 points better for it | +0.5 [0.2, 0.8] | pass |

| | Out in 100 stories | Day | Marie hears it on air | Johnny tells her | He carries, % of the blow |
| --- | ---: | ---: | ---: | ---: | ---: |
| Round 52's rules | 64 | 43 | 40 | 52 | 71 |
| Learned, in a hurry | 83 | 32 | 60 | 38 | 79 |
| Learned, with time | 83 | 56 | 30 | 67 | 64 |
| Never | 0 | | 0 | 71 | 61 |

(The day counts a story that never gets out as 61.)

**What they learn.** In a hurry: air it the day they hear it, exactly like the fixed rule. With time: hold it until about day 56, and a week or more less if there is a rumour. They hardly look at whether Johnny has told Marie. So this is patience, not tact: Johnny gets eight weeks to tell her because the broadcast hurts him less the later it comes.

**It doesn't save their evenings.** Johnny tells her himself in 30 more stories of 100, and her evenings are only half a point better. He tells her late, and round 52 found that late is worth little.

**What is built in.** A story that only has to be out by the end gives no reason to be early. That the policy waits follows from this. What we didn't know is how much the wait is worth and to whom.

## Where each conclusion flips

| Finding | Assumed number (ours) | Where it changes |
| --- | --- | --- |
| Marie hears it on air in a hurry | Weight of the crash (30), how readily Johnny opens up (0.5) | 40 at weight 100, 44 at half as readily |
| Waiting lets Johnny tell her | How readily he opens up | +11 at half as readily |
| Waiting spares Johnny | Weight of the crash | +5 at 10, +7 at 100 |

**Limits.**
- Nobody else can break the story, and holding it costs the Newscaster nothing at their own desk.
- They can't warn Johnny that it is coming. That is the obvious next choice to give them.
- Half and half is ours.
