# Round 112: she has changed

**Passed, 10 of 10, and reproduced (8ea133344b58770b).** For the first time Marie decides by what she herself has lived through, and Johnny has to guess at it (`sims/she_has_changed.py`, 1,000 new worlds). The design is GPT's.

A volunteer service has said that it will bring a neighbour's groceries. Marie can take them over herself, which costs her the evening, or rely on the service. Johnny can go too. Each saw about half of eighty earlier requests, not the same half. Halfway through, the service got worse, got better or stayed as it was. Between the arms only what Johnny saw of Marie differs.

## Findings

| | He saw only the old Marie | He also saw some of what she did lately | He asks how it must look to her | He knows exactly |
| --- | --- | --- | --- | --- |
| **Service got worse:** he expects her to go too often or too seldom by | -20 | -8 | -1 | 0 |
| both go | 22% | 18% | 14% | 14% |
| nobody brings the groceries | 21% | 23% | 25% | 25% |
| **Service got better:** off by | +19 | +8 | 0 | 0 |
| both go | 7% | 9% | 10% | 10% |
| nobody brings the groceries | 19.6% | 18.6% | 17.9% | 17.8% |
| **Nothing changed:** off by | 0 | 0 | 0 | 0 |

- **Marie has a mind of her own.** What she has lived through decides 22 in 100 of her evenings. Failures of the service send her, successes keep her at home.
- **The misunderstanding comes from their two histories, and its direction turns with them.** After bad months he takes her for more careless than she is. After good ones he relies on her too much.
- **It doesn't have to arise.** In one couple out of five he is within 10 points of the truth all the same. If nothing changed he has no lean in either direction.
- **His error can do good.** If the service got worse, he goes because he thinks she won't. Understanding her saves double work, and 2 more deliveries in 100 are left undone.
- **He needn't see her to understand her.** Asking himself how the service must look to her by now takes nearly all of the lean out. By how far off he is, it is about as good as having seen some of her recent choices (1.5 against 1.4, from 3.8).

## Corrections, December 28, after GPT's review

- **"How it must look to her" was the wrong name.** The code takes how much it matters to her times *his own* view of the service. That is what she would do if she knew what he knows. He never asks what she has seen. Round 113 tests that.
- **It isn't as good as seeing her in general.** Error after bad months 2.4 against 1.6 for seeing some of her recent choices, after good months 0.9 against 1.6.
- **Understanding her can cost her.** After bad months he then goes less often, she goes as often as before, and more is left undone. Her balance falls from 43.5 to 41.8, and his rises from 56.7 to 57.2.
- **"One couple out of five" hangs on where the line is drawn.** GPT counts 10% within 5 points and 51% within 20.

## The canon line

Dan decided on December 28 that the simulator shall say when it changes. **Here it holds.** What Johnny saw of her once is no longer true, and nothing in him says so. In four couples out of five he is off by more than 10 points if the service changed. The way out exists, in asking how it looks to her. This round hands it to him. Whether he would come to it by himself isn't tested.

## What it depends on

| Assumption | If it changes |
| --- | --- |
| The poor service fails in 90% | At 60% her past decides only 9 in 100 of her evenings, and the first mark fails |
| The good one fails in 40% | At 20% understanding her saves only 0.6 deliveries in 100, since the service brings them anyway |
| Each sees half of what happens | At a fifth, asking how it looks to her helps by only 0.3, and the last mark fails |
| People they knew before sometimes changed | If never, both learn so slowly that the errand hardly changes (0.8 fewer double trips, 0.2 fewer missed) |
| Letting old times fade | Weighing three forecasts gives the same picture |

## Limits

- **The situation was made larger before the run.** With GPT's idea and our first numbers even perfect knowledge of her saved only 1.1 deliveries in 100. We took a longer recent time and a worse poor service.
- **One mark was lower than GPT's**, 0.8 and not 1 delivery in 100. The round gave 1.05 (0.97 to 1.12), so 1 is reached on average, but not surely.
- "How it must look to her" works because both look at the same service. In rounds 99 and 110 the same sign meant different things to each. There it would mislead him.
- She doesn't count on him, and neither can ask or tell. GPT wants asking in a round of its own.
- Understanding her is worth almost nothing to Johnny himself (0.5 at most on a scale of 100), so he has no great reason to look.
- One neighbour, one errand. Two people stand for any two. All numbers are assumed.
