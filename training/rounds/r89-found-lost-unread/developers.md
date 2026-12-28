# Round 89: found, lost, unread

**Passed, 28 of 28.** This is round 85's lab with the faults corrected that GPT found (`sims/who_read_it.py`), on 200 new labs. GPT read it twice before the marks were fixed. It replaces what rounds 85 and 88 claimed. Those two stay on record as they ran.

Wrong findings used without a warning, per 1,000 made. In the first six rows summaries lose nothing, and every helping agent misses 28.1% unless the row says otherwise.

| Lab | Writer misses | In all | Nobody ever knew | Somebody knew and let it go | A week |
| --- | --- | --- | --- | --- | --- |
| People, 20 a week | 10% | 32.2 | 4.1 | 28.1 | 0.6 |
| People, 20 a week | 28.1% | 37.7 | 9.4 | 28.3 | 0.8 |
| Agents, 20 a week | 28.1% | 29.6 | 16.8 | 12.8 | 0.6 |
| Agents, 200 a week | 10% | 41.3 | 11.8 | 29.5 | 8.3 |
| Agents, 200 a week, helpers miss 10% too | 10% | 22.3 | 9.9 | 12.4 | 4.5 |
| Agents, 200 a week | 28.1% | 47.1 | 29.6 | 17.5 | 9.4 |
| **The same, and summaries lose 12% of the warnings** | 28.1% | 52.7 | 36.5 | 16.2 | 10.5 |

## Findings

- **It takes both.** Worse eyes alone add 5.3 to "nobody ever knew", ten times the work with agents alone adds 7.7, both add 25.5. Within the agents' own lab, going from 20 to 200 a week costs 7.3 [6.8, 7.8] more when writers miss 28.1% than when they miss 10%.
- **One in five of those stood in a log.** 6.9 of the 36.5 had been found by the agent, left out of the summary, and signed off without the log being opened. That is the story as Dan chose it. Logs that Johnny opened and misread are under 0.1.
- **Good writers aren't enough.** If the writers miss as little as people but the agents who help Jacques and Armand still miss 28.1%, the lab is worse than the people's (+9.1). It is better (−9.9) only if both are good.
- **A second agent moves the problem.** At 133 findings each, "nobody knew" falls from 35.1 to 19.3, and "somebody knew and let it go" rises from 15.5 to 24.7. A second agent of another make finds more still, and the total doesn't change. That the found ones are the ones let go hasn't been traced finding by finding.
- **An Armand who always tells what he knows** takes the people's lab from 32.2 to 4.3 (or 37.7 to 9.7) and the agents' only from 52.7 to 36.6.
- **More reviewers help if there are ten times as many.** 100 checks a week each for Jacques and Armand, and not 10: 52.7 to 34.9. With 30 each, 47.6.

## Consequences of the scale we chose

More wrong ones a week follow from ten times the work: 4.5 to 10.5 against 0.6. The agents' lab also makes ten times as many right findings that get used, 167 a week against 17. The helpers do about 110 checks a week, without limit or cost, which is generous.

## Small effects, marked on both sides

Johnny opening everything saves 5.2. What he learns about where to look is worth 0.0. Jacques asking for the warning to go, the old rule, adds 1.2.

## What it depends on

| Assumption | From | If it changes |
| --- | --- | --- |
| Agents miss 28.1% | Code review benchmark, [arXiv 2610.13668](https://arxiv.org/abs/2610.13668) | At 10%, an honest Armand helps the agents' lab more (−26) and that mark is lost |
| Summaries lose 12% of recorded warnings | The same benchmark: found among the first five remarks and not among the first three, (71.9 − 63.3) / 71.9. Nobody has measured it for a lab's summaries | At 25%, 7.3 more that nobody knew |
| Misses are 0.64 alike | One model run twice on paper reviews, [arXiv 2612.05742](https://arxiv.org/abs/2612.05742) | At 0.95 a second agent's gain is unclear against its mark |
| Helpers miss 28.1% | Ours | At 10% the cost of volume within the agents' lab is unclear against its mark |

## Limits

- Several marks belong to one sum (all = nobody knew + somebody knew). Their passes aren't independent.
- The marks were set after trials on seeds 110000 to 110419, so passing says that the trials hold up, not that we guessed right.
- A lost warning is a random draw. In real work the crowded findings would lose theirs more often.
- "Frozen leanings" fix whether Jacques and Armand speak up. What they check still follows their experience.
- That agents hide nothing is our assumption. METR's worry about agents that work around their monitors isn't in here.
