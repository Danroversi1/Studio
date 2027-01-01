# Round 39: failed, 12 of 13 gates passed. A colleague who can check gets out of the trap Marie is in, but the check can cost what it was meant to protect

A teller was wrong half the time and has just changed, and is now right 95% of the time. For each account, a listener can rely on it, check it at a cost, or set it aside and learn nothing. The hurt, faith and record rules are the couple's (rounds 34 and 38). This is a new small simulator of our own, not the round 24 engine. Pairs are 60000 to 60599.

The four relationships differ only in two numbers, both ours:

| Listener on teller | Cost of a wrong account | Cost of a check |
| --- | ---: | ---: |
| Jacques on Johnny | 2 | 0.50 |
| Armand on Jacques | 4 | 0.15 |
| The Newscaster on Johnny | 4 | 0.80 |
| Ilya on Johnny | 1 | 0.15 |

An account that is right and used is worth 1. Results per 100 accounts after the change:

| Gate | Jacques | Armand | Newscaster | Ilya |
| --- | ---: | ---: | ---: | ---: |
| Being able to check helps the listener | +53.8 | +75.1 | +47.2 | +18.8 |
| They then rely on the teller unchecked at least 10 points more often | +57.5 | +40.7 | +63.9 | **−14.6, fail** |
| A teller who takes checks personally leaves the listener worse off | −18.2 | −64.3 | −8.1 | −34.6 |

The last gate: Armand's checks wear Jacques down 54 points more than the Newscaster's wear Johnny down (at least 10 needed), pass. Every interval is clear of its threshold; they are in `results/r39-at-work.json`.

**Why checking frees them.** When a mistake is costly and nobody can check, Armand and the Newscaster set aside practically everything (used 0.1% of the time), so they never see the change. One check is enough to start a new record.

**The failed gate.** For Ilya a mistake is cheap, so without a check he would simply rely on Johnny (74%). With one he checks 40% of the time and relies less (59%), though he is still better off. A cheap check replaces trust where trust was already affordable.

**The check that never stops.** Armand still checks 58% of Jacques's accounts though 95% are right, because for him a check costs less than even a small risk. If Jacques takes that personally he keeps 42% of his commitment and is right 69% of the time rather than 95%, which then justifies the checks.

## Where each conclusion flips

| Finding | Assumed number (ours) | Where it changes |
| --- | --- | --- |
| Checking brings back reliance, Jacques | Cost of a mistake | Unclear at half |
| Checking brings back reliance, Armand and the Newscaster | Cost of a mistake, cost of a check, limit | Holds everywhere tested |
| Checking lowers Ilya's reliance | Cost of a mistake | Turns into a gain at double |
| Taking it personally costs the listener | The teller's sensitivity, cost of a check | Holds everywhere, except the Newscaster at 1.5 times the check cost (no difference) |
| Armand's checks wear more | All four tested | Holds everywhere tested |

**Limits.**
- The four relationships are two numbers each. They show what such a position does to anyone in it, not who these characters are.
- That a teller who takes checks personally does worse is partly built in: checks can only hurt. The round measures how much, and for whom.
- Ability to check always helping is also partly built in, because nobody is forced to. The amounts and the effect on reliance are not.
- A check is always right, and always noticed.
- Falk and Kosfeld 2006 ([DOI](https://doi.org/10.1257/aer.96.5.1611)) found in an experiment that most people do less for someone who controls them, and that those who mind it read it as distrust. It supports the direction, not our numbers.

**Next.** The checks here pass between two people. Around Flight 608 an account passes through several hands, so the next step is a chain: Johnny to Jacques to Armand to the public.
