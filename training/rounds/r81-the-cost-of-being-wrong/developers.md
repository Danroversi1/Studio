# Round 81: what does Armand risk by being wrong about the public?

**Failed, 7 of 14.** 1,200 new worlds (103500 to 104699). All seven gates about the idea failed with an effect of exactly 0. The seven that passed only check the wiring. Repeated from scratch with the same result.

**Why exactly 0.** At the main price of harm (0.25) the policy that learning finds is one line: always go ahead, never check, never warn the public. The report about the public never tips a choice, so a wrong report can't change anything. It isn't a search that got stuck. On 80 test worlds that rule brings 889 per 1,000 findings, and the best of four other simple rules 797. A check costs 0.15 on every finding, while a wrong finding is worth only about 0.25 to avoid and comes about once in ten.

**A design fault, and it was ours to catch.** That sum could have been done before the pass marks were frozen. Neither GPT nor Claude did it. The main price sat where no decision was at stake. For the same reason gates 8, 9 and 12 prove less than they seem to here: at the main price they pass because nothing listens. The audits were tried on policies that do listen only in the unit tests.

**What the other prices show.** Armand was trained anew at each. These were registered as sensitivities and cannot rescue the round.

| Price of a harm | Choices changed by a wrong report, % | Extra loss per 1,000 | Checks per 1,000 | Told the public, per 1,000 | Unwarned harms | Wrong findings used, warned or not |
| --- | --- | --- | --- | --- | --- | --- |
| 0.25 | 0 | 0 | 0 | 0 | 101 | 101 |
| 1 | 0.07 | 0.04 [-0.09, 0.18] | 0 | 40 | 92 | 98 |
| 1.6 | 0.10 | 0.03 [-0.03, 0.09] | 15 | 403 | 16 | 80 |
| 2.5 | 0.47 | -0.02 [-0.17, 0.13] | 25 | 401 | 16 | 79 |
| 3.8 | 5.11 | 0.52 [0.14, 0.90] | 79 | 397 | 15 | 77 |
| 5.5 | 3.87 | 0.52 [0.21, 0.82] | 60 | 399 | 15 | 78 |
| 11 | 0 | 0 | every finding | 0 | 0 | 0 |

- **Being wrong about the public is cheap for an Armand who learns.** At its largest it costs 0.5 per 1,000, a tenth of the pass mark. Only at 3.8 and 5.5 is the loss clearly above zero.
- **It moves checks more than harms.** At 3.8, in the society where 60 in 100 accept, thinking that people accept less adds 48 needless checks per 1,000 and removes 1.2 harms. The money hardly changes: 1.8 [-1.1, 4.2].
- **No direction can be called costly or protective.** At no price do both societies agree on the sign with intervals clear of zero.
- **What a harm costs him is the strong lever, not what he thinks people want.** Between a price of 1 and 1.6 he starts warning the public, and unwarned harms fall from 92 to 16. But wrong findings in use only fall from 98 to 80. A warning moves most harms into the warned column. It does not undo them, and this ledger charges nothing for them.
- **Variable against flat harm:** flat 0.25 gives the same policy as the mixture. Flat 11 checks everything, like the mixture at 11.

**The deadlines are not settled.** At 5.5 a wrong report costs more on days with a bid that closes in 3 days than on days with one that closes in 10 (21 [17, 25] per 1,000 such days). At 1.6 he checks more under the tight deadline than under the slack one, 364 against 57 per 1,000 chances, which makes no sense for him. Openings fall on 7 days in 200, so learning has little to go on. Neither number should be used.

**How good are the policies?** The two starts agree at the low prices and at 11. At 5.5 they differ by 11 per 1,000 on the selection worlds, 20 times the effect being measured. So the small effects at 3.8 and 5.5 belong to these two policies and not to the best possible one.

**What this does to rounds 78 to 80.** In round 79 being wrong cost 15 per 1,000 because Claude wrote the rule by which belief weighs on Armand. Here he had to learn whether it should, and mostly it shouldn't. Several things changed at once, so this is not proof of one cause. "Hopeful mistakes cost, fearful ones pay" should not be used. Round 80 (anger) uses the same kind of written-in rule and a flat 11, so its result needs the same retest before anything is built on it.

**Tail.** Only a few catastrophes are among the main path's harms (0.018 per world, about 21 in all). Nothing is claimed about them.

**Published although nobody asked for a verdict:** at the main price the fixed-policy prices, the class-mean bills and eight of the twelve channel removals give 0, for the same reason. The other four stop him expecting the regulator or the customers, and matter in 1 world of 1,200. They are in `results/`. The four cells for each other price were computed after the run from the saved policies on the same worlds, with the simulator unchanged, and intervals from 2,000 resamples.

**The director's pair was not found.** The registration asked for the first bid where moving the deadline alone changes whether he checks. Of 8,373 bids that reached him, none qualifies: at this price he never checks.

**Before the next dial.** Work out by hand, or on test worlds, that the main setting has a decision at stake, before freezing any pass mark. Moving this round's main price and running again would be choosing the price after seeing the answer.
