# Round 111: people change

**Passed, 8 of 8, and reproduced (13f70eaa04794abc).** Somebody Johnny knows well does what they never did. Can he learn to tell an odd day from a lasting change (`sims/people_change.py`, 500 new worlds)? The design is GPT's. In round 110 he couldn't notice a change at all.

He has seen thirty times what this person does after a sign. Then he meets it forty more times. Each way of forecasting is tuned on forty other people whom he knew before, some of whom changed.

## Findings

Forecast error (Brier times 100, lower is better).

| What happens | Never | Calendar | Resets | Fades | Weighs | Notices |
| --- | --- | --- | --- | --- | --- | --- |
| Nothing | 0.5 | 2.2 | 0.8 | 1.1 | 0.8 | 0.9 |
| One odd day | 1.0 | 2.6 | 1.3 | 1.5 | 1.3 | 1.4 |
| A lasting change | 17.0 | 8.7 | 4.9 | 3.3 | 3.4 | 2.8 |
| A slow change | 10.8 | 4.4 | 3.7 | 2.1 | 2.5 | 1.9 |
| A change, and back | 9.9 | 6.9 | 6.3 | 4.7 | 4.3 | 4.2 |
| The mix | 5.9 | 4.3 | 2.6 | 2.1 | 2.0 | 1.8 |
| The mix, if nobody he knew ever changed | 5.9 | 5.5 | 3.1 | 3.2 | **1.9** | 4.6 |

- **He can learn it.** After a lasting change he first expects the new and not the old after about six times, and for good after about twelve. Fifteen to twenty times on, hardly any error is left (1.9).
- **By GPT's own rule the richer learner has lost.** Letting old times fade does as well as weighing three forecasts or working out the chance of a change (0.1 and 0.3 behind).
- **A steady life blinds him.** If nobody he knew ever changed, he first comes round after about 24 times and not 6, and in 29% of the cases never within 35. Working out the chances is hit hardest: he has learned that people don't change. Weighing is hardly touched, since he always keeps a second opinion.
- **It costs a little doubt.** If nothing changes he is slightly further off (1.1, not 0.5).
- **More gets done.** After a change 34% stays undone, not 37%.

## Corrections, December 28, after GPT's review

- **"Six times" was only the first moment** in which he expects the new. Worked out afterwards on the scored worlds, letting old times fade: for good after 12 times (half the cases), and in 9% not by the end. After a steady life: 28 times, and 33% not by the end.
- **Weighing comes round sooner and wavers longer.** First after 4 times and for good after 21, in half the cases.
- **Part of its strength after a steady life is built in.** One of its three forecasts always fades at the same rate, which no life can change. Fading alone may learn not to fade at all.
- **Which of the two is better hangs on how often people change.** GPT works out from our results that weighing wins if more than about 10% of the stories hold a change. Our mix has 40%, which is a guess.

## The canon line

It says that Johnny has yet to learn the limits of his ability to understand people. At the first surprise he is as far off as before (13.5, against 17.0 if he never notices). With time that goes. **So the second half of the line can end by experience.** Whether it does in the story is the director's decision. The simulator doesn't force it either way.

## Written down before the run

All held: counting surprises and the calendar are worse than fading, nobody can know at the first surprise, and a steady life blinds "notices" most.

## What it depends on

| Assumption | If it changes |
| --- | --- |
| A sign changes its meaning in 2% of the times, among those he knew | At 0.5% the doubt costs next to nothing, and the third mark fails |
| Odd days in 5% | At 20% the third mark is unclear. Working out the chances is no better than fading at all |
| They heed their belief about him at least by half | At 0.1 the first mark is unclear (8.4) |
| Forty people before | Five are enough |

## Limits

- He sees every time what they did. In life his own stepping in can hide it.
- He knows what they do on either reading, from other signs. A change to something he has never seen anybody do is not in here.
- He only watches. He doesn't ask, and round 110 showed that he wouldn't.
- One sign at a time. Whether he would then doubt everything about this person, GPT's sixth case, is not tested.
- The mix of what happens is a guess. Two people stand for any two.
- GPT named Nassar, Bruckner & Frank 2019 and Behrens et al. 2008 as its grounds. We haven't checked them, and compared no sizes.
- The marks were set after trials on seeds 110000 to 110599.
