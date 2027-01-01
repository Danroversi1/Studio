# Round 110: not knowing

**Passed, 9 of 9, and reproduced (5c62b8d992f813a9).** Johnny has never seen how somebody reads a sign. Does he know that he doesn't know, and is it worth it to him to find out (`sims/not_knowing.py`, 600 new pairs)? The questions are GPT's.

Each Johnny first gets to know forty people and learns how often others read signs as he does. Then he meets one person in seven moments. **Sure** is round 99's Johnny, who fills a blank from his own life. **Doubts** weighs both readings by what he saw and by how alike the two of them have been. It is the calibrated rival that GPT asked for.

## Findings

Forecast error (Brier times 100, lower is better), and how often he quietly finds out.

| The moment | Counting | Sure | Doubts | Finds out quietly |
| --- | --- | --- | --- | --- |
| Never seen, over all | 4.9 | 3.3 | 2.7 | 11% |
| Never seen, they read it as he does | 4.6 | 1.0 | 1.3 | 11% |
| Never seen, they read it the opposite way | 4.6 | 14.1 | 10.0 | 11% |
| Seen once | 4.6 | 2.4 | 1.6 | 4% |
| Seen 30 times | 4.8 | 1.2 | 0.4 | 0% |
| Seen 30 times, and it has changed since | 4.5 | 14.4 | 16.2 | **0%** |

- **Doubt helps a little everywhere and saves him nowhere.** Where they read a blank the opposite way, he is still worse than one who only counts.
- **He looks where he has seen nothing, and never where he has seen a lot.** The worst miss is with somebody whose reading he knew well and that has changed. He is certain, so there is nothing to look up.
- **He picks his moments.** Looking when he thinks it pays gains 0.15 of 100, doing it as often at random loses 0.11. Both are small.
- **Asking out loud is about something else.** He asks in about 26% of the moments, also those he knows well, since the answer tells him what they will do. With somebody he knows well, 30% stays undone and not 33%.
- **A question that gets no answer is worse than none.** Now they know that he knows, they step back, and he had counted on an answer (−0.7 for him).

## The canon line, tested

It became canon on December 28 that Johnny has learned that others may understand the world differently, and has yet to learn the limits of his ability to understand them. Later rounds report both halves again.

- **He sees them:** holds. 26 points closer than by his own past where he has seen how they read a sign.
- **He has a limit:** holds, and has moved. He now doubts what he never saw. He doesn't doubt what he once knew.

## Corrections, December 28, after GPT read the code

- **The same partner, with and without forty people before.** Worked out afterwards on the 600 trial pairs with separate random streams, so no scored result. Over the natural mix of blanks: 2.82 without and 2.90 with (no difference, ±0.22). Where they read the sign as he does, his past helps (1.87 to 1.43). Where they read it the opposite way, it hurts (9.02 to 10.10). **Knowing many people makes him surer, not more right.**
- **"Changed" shows what outdated knowledge costs, not whether he can notice.** He is scored right after the change, before anything could have told him, and every change went from alike to opposite.
- **An unanswered question still gets more done** (35.0% to 33.1% undone). Johnny pays for it: 0.5 of his 0.7 loss is the price of asking.
- **Doubt lowers the large misses and raises the small ones.** In plain points he is 12.5 off with doubt and 11.3 without.

## Written down before the run

- **What he learned from forty others adds nothing on average.** In the registered runs the partner differed too when the forty were left out, as GPT pointed out, so they couldn't show this. See the correction below, where the partner is the same.
- The rest held. With people 95% alike, doubt buys little.

## What it depends on

| Assumption | If it changes |
| --- | --- |
| Finding out costs 0.02 | **At 0.1 he hardly ever does,** and three marks fail or are lost. How often he asks is a matter of a price we made up |
| They heed their belief about him at least by half | At 0.9 an unanswered question costs him only 0.2, and the ninth mark fails |
| People read 80% of signs alike | At 95% the third mark is unclear (2.2) |

## Limits

- **Nothing in him allows for change,** so that he never doubts what he once knew is built in. The finding is what it costs. A Johnny who learned that people change is the next step.
- A sign tells them the same or the opposite, and nothing between.
- An answer is honest and comes at once. When he decides to ask he takes an answer for certain.
- GPT's learned mixture is not built. The calibrated rival is.
- Two people stand for any two. The marks were set after trials on seeds 114200 to 114799, and the fourth was moved then (see `separately.md`).
