# Round 92: he tells Marie

**Passed, 11 of 11, and reproduced (d7a200d469f57cb4).** Johnny knows something that will change their life. Marie has a step in that life to decide on, and doesn't know. The questions are GPT's (`sims/he_tells_marie.py`, 200 new couples). It asked for four askers and for whom Johnny names. This round is Marie only. The others are next.

Marie learned from 40 small matters with him how often he stays silent, how often "that's everything" was true and how often he comes back with the rest. She uses that and nothing else (Bayes' rule), and picks what is worth most to her: take the step with him, go for a smaller plan of her own, find out for herself, or wait. She never sees which way he chose, what he knows or since when. Neither of them knows of an end.

## What each way of telling does to her

He knows that it changes everything. "Later" is two weeks. The step is worth −1.5 to her in truth, her own plan 0.25.

| He tells her | How she ends | Takes the step without knowing | He picks it |
| --- | --- | --- | --- |
| Everything now | 0.22 | 0% | 55% |
| Now that there is something, in two weeks what | 0.17 | 3% | 11% |
| Half now, "there is more", the rest in two weeks | 0.17 | 3% | 17% |
| Half now, "that's everything" | −0.20 | 25% | 6% |
| Nothing now, everything in two weeks | −0.80 | 57% | 6% |
| Nothing | −0.98 | 69% | 4% |

## Findings

- **The truth two weeks late is nearly as bad for her as silence.** By then more than half have decided. If the chance passes quickly, three in four.
- **"There is something" does almost all the work.** With no content at all it spares her what the whole truth would.
- **The same half is worth more if he says that it is half** (+0.37).
- **Even half passed off as all serves her better than waiting to tell it properly** (+0.60), because it tells her that something touches them. Not if she has already seen his approval: then the false "that's everything" is the worst he can do (−0.15 against 0.18 for silence).
- **Once she has seen his approval herself, nothing he says does better than her own plan** (−0.015). She guards herself. His words helped her only while she depended on them.
- **He puts it off when he thinks it can be undone:** 33% tell her later, against 6%. Then 36% of the Maries take the step without knowing, against 6%.
- **He plays down what touches them only a little:** 7% tell all at once, 80% later or never. For her it makes no difference then.

## Asked separately: is half heavier for him than all or nothing?

Written down in `separately.md` before the run. According to PubMed, Peer, Acquisti and Shalvi (2014, [DOI](https://doi.org/10.1037/a0035392)) found that people who confess partly feel worse than those who confess fully or not at all.

| | Against all told | Against nothing told | |
| --- | --- | --- | --- |
| Hers to decide, right after he speaks | +0.025 [0.020, 0.030] | +0.009 [0.004, 0.014] | holds, barely |
| The step can be undone | −0.004 [−0.009, 0.001] | +0.009 | does not hold |
| She has seen his approval | +0.025 | +0.039 | holds |

After a week, half is lighter than nothing where she hasn't seen it (−0.010). So this is a weak and passing effect here. No rule says that half should hurt. It comes from three things that apply to every way of telling: speaking stirs it up, what is kept back weighs on him, and so does seeing her decide on a wrong picture.

## What it depends on

| Assumption | If it changes |
| --- | --- |
| Finding out for herself costs her 0.10 | **At 0.02 only 28% have decided after two weeks, and the mark is lost.** She checks |
| The step is worth −1.5 if it changes everything | **At −3 it is 34%, and the mark is lost.** The more is at stake, the less she relies on silence |
| It is worth 1 if nothing touches them | At 0.5, 37%, unclear |
| Keeping it from her weighs on him | If it weighs nothing, "he puts it off" is unclear |
| How long later is (1 to 8 weeks), how long they know each other, how unsteady she is, what being believed is worth to him | All hold |

## Checks

- What looks the same to her gets the same answer: half of a grave thing passed off as all, and all of a small thing, give identical beliefs week by week.
- Her choices don't change with how long we watch. That was the weak point of round 91.
- Beginning with "I signed it" or with "it wasn't in the summary" is the same to this Marie, since she hears both before she decides. GPT expected that too, so we didn't run it.

## Limits

- All sizes are assumed, and so is the step itself. What they have to decide is Dan's.
- He always comes back when he said he would. She allows for the chance that he won't.
- He knows how she tends to decide. He can't be wrong about her here.
- Whether she comforts him, and what it does to them later, is not in here. Round 74 has some of that.
- The marks were set after trials on seeds 111000 to 111499.

## Added after GPT's review (December 28)

The verdict stands. GPT asked for four checks and a better reading of one result. We ran the checks on 200 trial couples, not on the scored ones.

- **"Half now beats all of it later" mixes two things**, how much she hears and when. Nearly all of the difference comes from steps she didn't take (0.32 × 1.75 = 0.56 of 0.60). The cleaner results are that notice alone does as well as telling in stages, and that hiding that there is more costs her 0.37. What counts is whether she still has a choice when he speaks.
- **She can't recognise a half passed off as all**, and until he speaks "late" is silence to her. Both are tests in `tests/test_he_tells_marie.py`.
- **How she learned.** In the round she learned the truth behind 80% of the small matters at random. If she learns only what he told her in full or what came out, and takes every other silence for nothing, she trusts silence more: 65% and not 62% have decided after two weeks. If little ever came out, 75% and not 65%. Every order between the ways stays the same.
- **The −0.015 once she has seen his approval is her unsteadiness.** With nearly steady choices it is +0.010.
- **What her caution costs when nothing happened:** she ends at 0.91 where 1 was possible.
- It is one telling. If he used "there is something" often, she would learn to give it less weight. That needs a round where both keep learning.
