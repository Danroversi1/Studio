# Round 76: is this reinforcement learning?

**Passed, 8 of 8.** 600 stories he never practised on (96900 to 97499), practice on 96500 to 96799, four trainings per reward. Dan asked for proof. Armand starts with every weight at zero in round 69's lab.

| RL term | Here |
| --- | --- |
| Agent | Armand, a policy with 13 weights |
| State, as far as he sees it | Was he warned, how hard today pushes, how far Jacques has been right |
| Action | Go ahead, check or stop. Then warn the public or not |
| Reward | Findings used, less a price for each check, warning and unwarned harm (60) |
| Return | The average over a whole story. What he does changes what Jacques and Johnny learn, and so what reaches him later |
| Update | Cross-entropy method: 40 policies play 96 stories, the best 6 set the next guess, ten times |

| Updates | Score per 100 findings | Unwarned harms per 1,000 | Checks | Warns when he knows |
| --- | --- | --- | --- | --- |
| 0 | -389 | 104 | 0 | 0 |
| 1 | 131 | 0.8 | 94 | 57 |
| 5 | 143 | 0.1 | 86 | 100 |
| 10 | 148 | 0.0 | 75 | 100 |
| 10, scores scrambled | 35 | 9.8 | 26 | 65 |
| 10, harm costs him nothing | -389 | 104 | 0 | 0 |

- **Behaviour follows the reward.** With the scores handed to the wrong policies he ends 113 behind [106, 121].
- **A second kind of learning runs inside every story.** Johnny and Jacques hold a value for warning and one for silence, and each outcome moves the value of what they did 20% towards it. Warnings reach Armand 16 points more often late in the story for it [15, 17].

**Read with care.**
- The scrambled runs improve too (from -389), because almost any change from "always go ahead, never warn" does less harm, partly by using less than half the findings. The proof is the gap, not the rise.
- The careless Armand ends where he began, because going ahead without a word is already what that reward asks for. It shows that he stays careless, not that he learns to be.
- Nearly all the gain comes with the first update. This is an easy problem.
- At a harm price of 15 in the scoring, the gain over the start shrinks to 71 and misses its mark of 300. That is mostly the scale of the price.
- This is policy search, a simple and old branch of RL ([Szita and Lőrincz 2006](https://doi.org/10.1162/neco.2006.18.12.2936)). No neural network, no gradient, no deep RL.
- Not every round learns: 71, 73 and 75 train no policy, and in 74 Marie compares a fixed set of 96 plans. The live Studio does not run any of this.
- The rewards, and the lab, are authored. It shows that the learning is real, not that the lab is.
