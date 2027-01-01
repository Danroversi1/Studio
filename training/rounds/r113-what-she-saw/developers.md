# Round 113: what she saw

**Passed, 8 of 8, and reproduced (f475e8ab6f5dee60).** GPT found that round 112's Johnny didn't put himself in Marie's place. He asked what she would do if she knew what he knows. Here he can ask what *she* has seen, and he has to learn whether that helps (`sims/what_she_saw.py`, 1,000 new worlds). The design is GPT's.

Every delivery route has a good and a poor stretch, and each of the two saw one of them. Johnny saw what Marie did on 80 earlier routes, and on seven in ten he knew which notices had reached her. Then comes a new route. In one life she takes the notices as they are. In another she knows that they exaggerate, and he could see that she gives them little weight. In the third she has found that out where he couldn't see it.

## Findings

Error of his forecast of her (Brier times 100, lower is better).

| | She takes them as they are | She gives them little weight, he could see it | The same, and he couldn't |
| --- | --- | --- | --- |
| Round 112's way | 3.9 | 2.3 | 2.2 |
| A curve from his own view | 2.6 | **0.7** | **0.7** |
| **His own view, and what reached her** | **1.2** | 0.8 | 1.1 |
| The same, with another route's notices | 2.7 | 0.9 | 0.9 |
| Follows her notices blindly | 0.3 | 1.6 | 1.6 |
| Knows what she really holds | 0.5 | 0.4 | 0.3 |

- **He comes to use what she has seen.** He gives it a weight of 0.47 where it counts and 0.10 where she disregards it. Nobody tells him which.
- **It works in both directions,** whether she saw worse or better than he did. It brings about three quarters of what knowing her view would bring.
- **Out of his sight it misleads him.** If she has changed her mind about the notices since, putting himself in her place makes him worse than going by his own view (1.1 against 0.7).
- **Following her notices blindly is as good over the two lives together** (0.98 against 1.01). It wins by far where she follows them too, and loses where she doesn't. So learning doesn't beat every simple rule here.
- **For the errand it changes little.** If she takes the notices as they are, 22.8 deliveries in 100 are missed, not 23.3.

## The canon line

**Both halves hold.** He learns that she has seen something else than he has. And he doesn't notice when that is no longer enough. The more he relies on her view, the more a change out of his sight costs him.

## What it depends on

| Assumption | If it changes |
| --- | --- |
| He saw 80 earlier routes | At 30 he can't tell yet. Three marks are unclear |
| He knows on 7 routes in 10 what reached her | At 3 in 10 two marks are unclear |
| Once she knows, the notices keep a fifth of their weight | At half, putting himself in her place still helps, and the last mark turns around |
| They saw different stretches half of the time | At a fifth all holds but the last mark, which is unclear (0.149 against 0.15) |

## Limits

- That another person's notices might matter is given to him. He learns whether they do. He doesn't invent the idea.
- He gives them too little weight (0.47 where about 0.8 would be right), partly because on three routes in ten he doesn't know what reached her and the line treats that as "the same as I saw".
- The notices that reached her could tell him about the service too. He doesn't use them for that.
- He can't ask, and she doesn't count on him. Two people stand for any two. All numbers are assumed.
- The marks were set after trials on seeds 110000 to 110999.
