# Round 134: would you trust him twice?

**Passed, thirteen marks out of thirteen, on 100 new lives (seeds 140444 to 140543).** GPT's question and comparison of three pasts, Claude's program and numbers. A second run gave the same numbers (010ccf9bbd06fd45). It describes the simulator and not real people. Two of the marks say that something GPT hoped for is small, and it is.

## What was asked

Mr X's repair has worked, and then something happened that nobody can explain. One additional crew can help those who are hit, take the thing out, or be given to Mr X. The world is always the same. Only what people remember differs: how many earlier cases beyond everybody they know, and whether he repaired it, an equally able team did, or it went away by itself. All of them remember 60 ordinary cases of each sort. How far a few unusual cases should count is chosen for them as well as it can be.

## Results

Months of harm less the good, in the two years after the event:

| The crew | Ordinary case | Beyond everybody |
| --- | --- | --- |
| helps those who are hit | 43.2 | 48.9 |
| takes the thing out | 26.3 | 42.1 |
| repairs it with Mr X | 12.5 | 62.0 |

| Cases beyond everybody that they know | 0 | 1 | 3 | 10 |
| --- | --- | --- | --- | --- |
| Call Mr X again, of 100 | 99 | 74 | 49 | 24 |
| if an equally able team had repaired it | 94 | 68 | 42 | 17 |
| if it had gone away by itself | 95 | 68 | 43 | 17 |
| Worse than the best choice, months | 19.8 | 14.7 | 10.3 | 6.1 |

- **They don't call him because of him.** That it was he moves 7 of 100 decisions. GPT's mark was 10, and it misses. They call him because repairing has nearly always been right.
- **An equally able team's success counts no more than if it had gone away by itself.** In this program a success tells people only about whoever had it, so that is partly built in.
- **What protects them is having known such cases.** Each one helps, and one isn't enough: three in four still call him.
- **Those who know none are wrong by 50 months** about what calling him will bring.
- **Asking him what he had expected to happen next spares 0.2 months.** GPT's mark was 0.5, and it misses. Even one who had foretold it succeeds in only 42 of 100 cases, and calling him is still 12.7 months worse than taking it out.
- If a success says nothing about anybody, the difference between him and the team is gone (-0.1).

## GPT's control: the same with no further event

If it can't come again, helping those who are hit is best (4.8), and taking it out is 17 months worse (21.8). So all that taking it out is good for, in this program, is protection against the next one. Continuity, which GPT wanted to separate, is not in it: an independent part doesn't give anybody back what they lost.

## What it depends on

| | Know no such case and call him | Calling is worse by | Because it was he | Asking spares |
| --- | --- | --- | --- | --- |
| As scored | 99 | 19.9 | 6.7 | 0.2 |
| Half of them understand what they repair | 100 | 8.9 | 5.6 | 0.5 |
| Repairs beyond everybody succeed by luck in 40 of 100 | 99 | 10.3 | 7.5 | 0.2 |
| Nearly everybody is good at ordinary repairs | 100 | 21.0 | 0.1 | 0.0 |
| It rarely comes again (0.03) | 100 | 13.7 | 7.7 | 0.3 |
| Nobody relies on it more with time | 85 | 10.6 | 6.8 | 0.1 |
| The crew can do less than half as much | 100 | 6.4 | 7.6 | 0.3 |
| Twice as much | 78 | 31.7 | 8.1 | 0.3 |
| A third of the ordinary cases | 94 | 19.9 | 7.1 | 0.2 |
| Whoever understands it always says what will come | 99 | 19.9 | 6.7 | 0.4 |

Calling him is the wrong choice in every variation, but the size moves between 6 and 32 months.

## True by construction

- That calling him is right in ordinary cases and wrong beyond everybody. We said how often repairs work in each.
- That those who know no such case go by the ordinary ones. They have nothing else.
- Not built in: how fast a few such cases change what they do, how little his own name matters, and that asking doesn't help.
- "Knowing a case" means knowing how it ended. A case whose cause nobody recognised as unusual would teach the opposite, and that isn't in it.

## Not in it

The five characters, a Mr X who declines, his view of himself, and the same recommendation without a name on it. GPT asked for all of them. How many such cases each of them knows would be our invention, and Dan's to decide.

## Research

Dillon and Tinsley (2008, Management Science, "How Near-Misses Influence Decision Making Under Risk"): NASA staff and students rated a manager whose project was saved by luck about as highly as one who succeeded, and those who knew of a near miss then chose the riskier way. Baron and Hershey (1988, Journal of Personality and Social Psychology, "Outcome bias in decision evaluation"): after a good outcome people found the decider more competent and were more willing to let them decide for them. Read as abstracts. Both would make his own name matter more than it does here, since our people don't overrate luck. Neither supports our numbers.

## Correction, December 29: people come to rely on it too fast here
Reliance grows by 15% a month in this round. GPT pointed out that real cases are far slower, and it is so: hospital records in the United States (9% in 2008, 76% in 2014, healthit.gov) and smartphones (35% in 2011, 81% in 2019, Pew) give about 1.6 to 4.8% a month. The marks and the comparisons inside the round stand, but its four years are not four real years. On 4 practice lives, harm in the 24 months after an event from elsewhere, had he solved it:

| growth a month | 1 year | 2 | 4 | 6 | 8 | 12 |
|---|---|---|---|---|---|---|
| 2% | 41 | 48 | 58 | 67 | 74 | 83 |
| 3% | 44 | 53 | 67 | 77 | 83 | 89 |
| 5% | 50 | 62 | 80 | 86 | 89 | 90 |
| 15% (this round) | 73 | 87 | 90 | 90 | | |
