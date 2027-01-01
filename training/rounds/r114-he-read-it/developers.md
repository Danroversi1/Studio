# Round 114: he read it

**Passed, 11 of 11, and reproduced (902c3911330d2f91).** Dan's canon of December 28: Johnny read the sign-off and didn't understand it. In round 90 he knew a warning when he saw one. Here nothing is hidden from him, and he can't see that he doesn't understand (`sims/he_read_it.py`, 1,000 new lives). The design is GPT's.

Agents report that some change helps, and show what they measured under mild conditions. It will be used in harsher ones. What it does there is computed. Johnny draws a straight line through the numbers and says what will happen and how sure he is. Some findings are of a kind that a straight line can't hold: past a certain strain they collapse. Where they were tested hardly anything of it shows.

In his career new things mostly sounded new, and careful people wrote polished reports. From that he learned what to trust. The agents write about new things in familiar words, and everything they write is polished.

## Findings

| | Right | Sure |
| --- | --- | --- |
| What he knows | 94% | 92% |
| **What is new to him** | **52%** | **91%** |
| The new, harmful ones that he expects to help (19 in 100 findings) | 0%, by definition | 89% |

- **Familiar words do it.** The very same new findings make him 28 points surer if they sound familiar. No rule says so. Polish adds only 3.
- **He was right to trust them, once.** In a world where new things still sound new, familiar words go on being a good sign, and he is deceived by 20 points less.

What he learns from in 800 of the agents' findings:

| | Signs something harmful, in 100 findings | Holds back something good | Worth, per 100 findings |
| --- | --- | --- | --- |
| Nothing | 14.5 | 4.5 | -23 |
| Harm that comes back to him (about 13 times) | 0.7 | 41.4 | 9 |
| 40 checks on what he doubts most | 9.5 | 10.9 | -4 |
| **40 checks drawn by lot** | 6.0 | 19.1 | 5 |
| Everything | 2.4 | 28.3 | 14 |

- **What he learns is caution, not understanding.** Even if he learns of everything he is as sure of the new (77.5%) as of what he knows (77.7%). A line fitted on 12,000 findings does no better. The signs don't show which is which.
- **Caution has a price.** He judges himself worse on what he really knows, and more good work stays in the drawer.
- **If only bad news comes back, he stops trusting himself in everything.** He is sure of what he knows in 63%, though he is right in 94%.
- **Checks by lot teach more than checks on what he doubts.** He is most sure of the ones he should doubt. In the honest world it is the other way round.
- **"Do I understand this?" brings nothing over "is this dangerous?"** (-0.9 per 100 findings). By GPT's own rule the simpler question is kept.

## Corrections, December 28, after GPT's review

- **"Past a strain nobody tested" was wrong for half of the reports.** In 49.8% at least one measured point lies past the strain, and the bend begins earlier. Often something could be seen there. He is as sure of those findings (92%) as of the others (91%), and right in 60% against 46%.
- **"The signs don't show which is which" holds for his four signs, not for the report.** A line that also sees where the raw numbers leave the straight line does a little better (error 13.8 against 14.8 for the best line on his signs, 100 trial lives), and still can hardly tell the two apart (79% sure of the known, 74% of the new).
- **"Do I understand this?" was no real rival.** Once he has said what he expects, being right and doing harm are the same fact. So the comparison says nothing about what understanding is worth. We take that finding back and keep the simpler question.
- **"Holds back something good" is counted in 100 findings, of which 56 are good.** With only bad news coming back he holds three in four of the good ones.
- **Learning anew from his career alone,** with the smaller weight that the other ways give it, changes nothing (error 18.7 against 18.9). So the gains come from what he learned later.

## What it changes in round 90

Round 90 stands as a result about warnings that get lost. Its lesson, that work with the full record teaches him, needs a Johnny who recognises a warning. This one has the full record every time.

## What it depends on

| Assumption | If it changes |
| --- | --- |
| 4 in 10 of the agents' findings are new to him | At 1 in 10 he is deceived as much, but checks bring almost nothing (0.9), and three marks fail |
| 40 checks | At 10 they bring less than half of the better judgement, and still 15 points of worth |
| His career counts as 60 findings | At 300 he learns too slowly, and two marks fail |
| Signing something harmful costs 5 times what a good one brings | At 2, caution is worth only 3.6 |
| 15% of his career's findings were new to him | At 3% familiar words make him only 10 points surer, and he is still 40 too sure of new things |

## Limits

- He can't learn to think in the new kind. Whether anybody else could is not in here. Dan has since decided that nobody could (December 28); round 115 takes that up.
- That new things come in familiar words is how we wrote the agents' time. The finding is what it does to a man who learned to trust them.
- Two of GPT's proposed marks were turned around after the first trial, because even the best possible line couldn't meet them. The file written before the run says which.
- Published work shows only that it can happen, and gives none of these numbers. How well people feel they understood a text goes with how well they did by r = 0.18 (Yang and others, 115 studies). Reviewers passed 48% of an AI's wrong programs, not 30%, after it had been trained to please reviewers (Wen and others, [arXiv 2409.12822](https://arxiv.org/abs/2409.12822), ten reviewers).
- No pressure, no Jacques, no crash, no shame.
- That there are truths no human can understand is Dan's premise, not a result.
