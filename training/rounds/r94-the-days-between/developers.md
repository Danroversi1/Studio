# Round 94: the days between

**Passed, 10 of 10, and reproduced (b1a46650b00fa97b).** Rounds 89 to 93 were single scenes. Here they share one Johnny, one clock and one amount of harm that can still be prevented (`sims/the_days_between.py`, 300 new worlds). The design is GPT's.

Each week Johnny has one block of time: try to end the harm, find out why the warning was missing, or neither. A talk with Marie takes no block. After that Marie decides, a review by somebody else may end the harm (3% of the weeks if it is slow, 40% if it is quick), and somebody may ask him for a name. No day is fixed on which it all comes out. Marie, Armand, the Newscaster and the families are those of rounds 92 and 93, and his shame moves as in round 91.

He plans in a model of his world. How often a review ends the harm he counted over 30 earlier weeks. What the others do with a name comes from his memories, and how handy he is from his small mistakes. He never sees what is still to come. The three ways to live in this world:

| | Separate | Continuing | Anticipating |
| --- | --- | --- | --- |
| Knows that a repair works better once he knows why | no | yes | yes |
| Brings along whether the harm has ended when he is asked | no, he goes by how often it goes on by then | yes | yes |
| Expects that others may end it later | no | no | yes |
| Expects to be asked | no | no | yes |

All three are judged in the same world by what really follows, computed exactly.

## Findings

- **What happened in one scene changes the next.** Asked for a name, he gives it in 50% of the cases if his repair failed and in 3% if it worked.
- **What may happen tomorrow changes today.** Expecting others changes his very first week in 73% of the worlds. He starts on the harm himself in 30% where the review is slow and in 10% where it is quick. Without that expectation it is 90%.
- **It pays for him** (1.01 [0.90, 1.12]) **and others pay for it.** Where the review is slow, the harm goes on for 7.9 weeks and not 4.7. In 10% of the worlds it ends sooner.
- **The wrong forecast costs most.** If he takes a slow review for a quick one, he starts in 10% and the harm goes on for 11.2 weeks. For him the right forecast is worth only 0.15.
- **Marie's deadline moves the talk and nothing else.** If her chance is about to pass, he says something in the first week in 76%, against 64%. Whether he starts on the harm stays the same (31% and 30%).

## Written down before the run

All five expectations in `separately.md` held. The continuing Johnny ignores the review exactly, by construction. Bringing along the result is worth only 0.013 to him, although it moves his answers so much. Knowing why is worth 0.12. An impatient Johnny (0.9 a week) loses both marks.

## What it depends on

| Assumption | If it changes |
| --- | --- |
| A later week counts for 97% of this one | **At 90% others no longer pay for it** (0.9 weeks less harm): he starts on little anyway |
| Harm to others weighs 0.5 a week | At 0.25 unclear (1.7 weeks), at 1.0 it holds |
| A week of repairing costs him 1 | At 2 unclear (11 points) |
| A slow review ends the harm in 3% of the weeks | At 10% unclear (1.6 weeks) |
| Knowing why lifts a repair from 20% to 50% | At 30% unclear: then there is little to bring along |
| He is asked in 25% of the weeks | At 10% unclear (0.08) |

## Limits

- **That he leaves it to others follows from two assumptions:** a repair costs him effort, and apart from his own relief he doesn't mind who ends the harm. The round shows what follows in a joined world. It doesn't show that people are like this.
- He learned his model before the story starts. He doesn't update it week by week, so a slow review never teaches him that nobody is coming. That is the next step.
- The others don't talk to each other, and Marie doesn't act on the harm.
- "Separate" would give a name in nearly every world sooner or later, because he never brings along that the harm is over.
- In the first version a name could be given again every week. That was changed before any mark was set.
- The marks were set after trials on seeds 112000 to 112599.

## Added after GPT's review

- **Which comparison shows what.** 30% against 10% is the clean evidence that the expected review changes today. The fall from 90% holds everything else that he expects as well, such as being asked.
- **Two separate sources of harm.** Expecting others correctly adds 3.2 weeks. Trusting a slow review too much adds another 3.3. Noticing the silence could win back some of the second, not of the first.
- **The name after a repair is compared in matched moments:** the same person, the same shame, the same knowledge, the same questions by the same people. Only the result differs. Part of the gap is there because a repair that worked leaves a name little to do.
- What the four links are worth doesn't add up to 1.01, because one can stand in for another.
- We call it a divergence of interests and not selfishness, until we know what his aims leave out.
