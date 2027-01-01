# Round 98: what they think

**Passed, 8 of 8, and reproduced (51bb8a6be1ef8926).** Somebody is wrong about what Johnny knows. Can he work out what they will do, if he has never met such a mistake (`sims/what_they_think.py`, 600 new pairs)? The question is GPT's, after round 97 showed that counting alone can look like thinking about minds.

Two people share 12,000 ordinary matters. One is told and sees a sign of whether the other knows. Signs are right there, so Johnny has never seen what somebody does who wrongly thinks that he doesn't know. Then learning stops, and three ways to expect it are compared, all from the same past:

- **Counting:** what they did after this very sign, or in general if he never saw it.
- **Likeness:** how much the sign looks like others.
- **Perspective:** what the sign told him when he was the one who saw it. Whoever expects more does less, and how much less he learns from what he saw this person do.

## Findings

How far off he is, in points, and what comes of it.

| They wrongly think | Way | Off by | He deals with it | Both do | Stays undone |
| --- | --- | --- | --- | --- | --- |
| He doesn't know | Counting | 26 | 42% | 25% | 19% |
| | Likeness | 11 | 17% | 9% | 27% |
| | Perspective | 9 | 29% | 17% | 22% |
| He doesn't know, but the sign looks good | Counting | 26 | 42% | 25% | 19% |
| | Likeness | 28 | 43% | 26% | 19% |
| | Perspective | 9 | 29% | 17% | 22% |
| He said "I'll take it" | He has no idea that they think so | 28 | 40% | 5% | 51% |
| | Counting | 5 | 54% | 7% | 39% |
| | Perspective | 10 | 51% | 7% | 41% |

- **Perspective reaches a belief that he never met.** Counting can't. Going by the looks nearly can, until a sign looks good and means the opposite.
- **Understanding them doesn't get more done.** He sees that they think they are alone, so he leaves it to them. Less is done twice, and slightly more stays undone.
- **Understanding helps where they lean on him.** If he knows that they think he took it on, it stays undone in 41% and not 51%.
- **It needs no mind reading there.** He has seen what they do after his word, and counting is closer than perspective by 5 points.
- **With somebody who acts alike whatever they saw,** perspective is 4 points off and counting 3. It reads a little into them that isn't there.

## Written down before the run

- Likeness is nearly as good if the sign looks like what it means (2 points behind; we said 0 to 6).
- He loses little himself: 2.1 by counting and 0.4 by perspective, where the matter is worth up to 100.
- All that we said about long experience, people unlike him and high stakes held.

## What it depends on

| Assumption | If it changes |
| --- | --- |
| They shared 12,000 ordinary matters | **At 3,000 three marks fail:** the lead over counting and over likeness is about 3 points |
| They keep their word at least 60% of the time | **At 20% two marks fail:** he takes it that others are like him, and they are not |
| The last time counts for 0.005 | At 0.002 he learns too slowly, and the lead over counting is 8 points |
| It is worth at least 0.3 to each | At 0.1 the lead over counting is 12 points, right at its mark |
| Somebody does just anything in 5% | At 20% he reads 6 points into a person who doesn't heed signs |

## Limits

- **That somebody acts on what a sign tells them about him is given to perspective.** So is that it tells them what it tells him. That it goes beyond what he has seen follows from this. What the signs mean, and whether this person heeds them, is learned. The round shows what such an ability is worth, not that it arises by itself.
- In ordinary matters the signs for "he doesn't know" are always right. If they sometimes failed, counting would catch up.
- One moment, one decision, and he always sees which sign they saw, except where the table says that he has no idea.
- No sizes were compared with experiments. We couldn't open the tables that GPT named.
- Two people stand for any two. Nothing here is about Johnny or Marie in particular.
- The marks were set after trials on seeds 113600 to 114199. What was changed before is in `separately.md`.
