# Round 139: a longer life, with more changes of situation

**Passed, ten marks out of ten,** on 1,000 new couples (seeds 142074 to 143073; scored from 143074). First of the two redesigns allowed after rounds 137 and 138, which stay failed. GPT's design and marks, Claude's program and numbers. It describes the simulator and not real people.

## What was asked
Does accumulated experience improve his judgment of when knowing her helps? Everybody has a core, and every stretch of life bends it. How much differs from person to person, and nobody sees it. He lives through twelve such stretches with her, thirty occasions each, and then foretells a new one.

## Results
Brier x100 for a new stretch, less is better, both of them together. Mild: people are 0.5, 0.7 or 0.9 consistent. Wide: 0, 0.3, 0.7 or 1.

| | Mild, after 3 | 6 | 9 | 12 | Wide, after 3 | 6 | 9 | 12 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| New, knows only people | 3.65 | 3.65 | 3.65 | 3.65 | 3.65 | 3.65 | 3.65 | 3.65 |
| Always half | 3.01 | 2.83 | 2.74 | 2.69 | 3.20 | 3.06 | 2.97 | 2.93 |
| Learned from twenty people, then fixed | 3.01 | 2.80 | 2.69 | 2.63 | 3.26 | 3.10 | 3.00 | 2.95 |
| A part for everybody, by length of life | 2.98 | 2.74 | 2.60 | 2.51 | 3.21 | 3.04 | 2.90 | 2.85 |
| **Kept life, and a consistency of her own** | **2.96** | **2.72** | **2.57** | **2.50** | **3.13** | **2.92** | **2.80** | **2.74** |
| The same, told the true numbers of the world | 2.94 | 2.70 | 2.56 | 2.49 | 3.12 | 2.90 | 2.79 | 2.74 |

- **After twelve stretches 32 in 100 fewer errors than a new one in the mild world, 25 in the wide one.**
- **Lead over half:** Johnny 0.20 and Marie 0.19 (mild), 0.18 and 0.19 (wide). It grows from 0.05 to 0.19 and from 0.07 to 0.18.
- **All along the way,** counting every forecast before a stretch: 2.85 against 2.95 for half (mild), 3.03 against 3.14 (wide). He doesn't pay for it early on.
- **Where nothing carries over** it costs 0.05. Half costs 0.11 there, the part for everybody 0.29.
- **More varied beats longer.** With as many occasions in only three stretches he is at 2.62 (mild) and 2.82 (wide), instead of 2.50 and 2.74. No mark was set for this.

## The simpler rival
In the mild world the part for everybody is nearly as good (2.51 against 2.50). It falls behind in the wide world, where its lead over half is 0.07, and it costs 0.29 where nothing carries over. So by the rule written down before, the engine gets the richer learner.

## What it rests on
The leads fall to about 0.1, unclear against the mark, if he sees her only 10 times a stretch, or if people differ half as much. They hold for 6 and 18 stretches, for 20 people learned from instead of 100, and if pairs of circumstances matter twice as much.

## True by construction
See separately.md. Above all: he is given the right idea of the world, a core that is bent. He learns only the sizes. That is why he comes so near to the best possible. Twelve stretches were chosen after three had proved too few. She doesn't drift over the years.

## The canon line
Not tested here: nobody changes out of sight in this round. Rounds 137 and 138 are the last word on it, and it held.

## Not in it
Wants, feelings, forgetting, the approved pasts, the other characters. This is knowing somebody, not yet knowing what to do.
