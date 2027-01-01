# Round 118: it reaches Mr X

**Passed, 10 of 10, and reproduced (8a7d8c0aa39fb071).** Dan's question of December 28: the page climbs from Johnny to Armand, Ilya, Marie, the government, and is finally shared with Mr X, the feared rival. What happens (`sims/it_reaches_mr_x.py`, 600 new lives)? The design is Claude's.

Three things can reach Mr X: what the finding can do, that it did harm, and that good people had read it and said it looked right. Each survives a retelling in 77%, and there are seven. He and Armand each leave it, mend it and use it at once, or try it out small first. Each has learned the odds from failures of others that he took over. Mr X could mend nearly all of them. The two answer each other's choices, among 300 such pairs, until nobody changes.

## Findings

| How it reaches him | He expects harm | He uses it at once | A second accident |
| --- | --- | --- | --- |
| The government keeps it | | | 4.5% |
| By word | 10% | 99% | 90% |
| The page, with what is left of the words | 10% | 99.5% | 91% |
| Johnny tells him everything | 30% | 80% | 76% |
| The same, and both are offered one trial together | 30% | 76% | 71% |

- **He does it because he was nearly always right.** That good people had passed a page that then failed is a bad sign, and he learns so from his own career. But only 15% still hear it at the end of the chain.
- **With three times as many failures that were beyond him in his past,** Johnny's telling brings a second accident down to 23%. The page alone doesn't: 87%.
- **If he is the exception and can understand it, he does the same.** A second accident then comes in 19%, mostly through Armand.
- **Armand always tries it out first if he is alone with it.** That Mr X has it makes him rush in 9.5% of the lives.
- **The trial together is taken up in 23%** and spares 5 points.

## Corrected after GPT's review (December 29, UTC)

- **The 90% is ours, not a finding.** That mending fails in 90% is assumed, and the 4.5% is just 0.90 times a trial that misses 5%. What was found is that he uses it at once.
- **Keeping it is only as safe as he is far from it.** If he finds it by himself with chance p, a second accident comes in about 0.045 + 0.855 p. Telling him everything is then better only if p is above about 84% (77% with the trial together). Round 119 takes this up.
- **Johnny's telling is perfect here.** Everything arrives and Mr X believes all of it. Whether he would believe Johnny isn't tested.
- **Over seven retellings** one thing survives in 16%, all three in 0.4%, none in 59%. What the finding can do is always taken to arrive, also by word alone.
- **That everybody's yes is a bad sign is partly given:** he learns only from failures, never from the pages that good people passed and that worked.
- **Each judges the other by his own expectation of harm.** Mr X takes Armand to be as sure as he is, and the other way round.
- **"He is the exception" can't change what he does,** by construction. It only shows what comes of it.
- **The second accidents aren't split** into Mr X's and Armand's in the table.
- **Checked:** with 40, 80 or 320 steps of answering each other the results are the same (120 of the lives).

## What it depends on

| Assumption | If it changes |
| --- | --- |
| The finding is worth 3 (harm costs 5) | At 1 Johnny's telling is enough (20%). At 8 it does nothing, and Armand rushes in 43% |
| Harm costs whoever did it 5 | At 2 Johnny's telling does nothing and Armand rushes in 45%. At 20 it is enough (12%) |
| Good people had passed 30% of the ordinary failures | At 10% their yes is a clear warning, and telling is enough (25%). At 80% it says nothing |
| What the other's prize takes from him: half of it | At 1.5 times Armand rushes in 23% |
| The trial together | Its gain is gone if there is no rivalry, if a trial is cheap, or if the prize is small |

What holds everywhere: with the page alone Mr X uses it at once in at least 77% of the lives, and sharing it makes a second accident far likelier than keeping it.

## Limits

- That mending it fails in 90% is canon and round 115. That Mr X was nearly always right is what we took "one of the brightest minds" to mean. From these two and a big prize most of the first finding follows.
- If the government keeps it, he never hears of it. No spies, no leaks. So keeping it looks better than it may be.
- Armand, Ilya, Marie, the agent, the director and the president only pass it on. They leave things out by chance, not because it suits them.
- He can't tell whether he is the exception because he sees the same in both worlds. That is built in.
- 77% per retelling is set after one example chain in [Moussaïd and others, PNAS 2015](https://pmc.ncbi.nlm.nih.gov/articles/PMC4426405): 30 units of information at the first person, 3 at the tenth. That alarm grew along their chains isn't in here.
- In models of races for AI, knowing how close a rival is can make things more dangerous or less ([GovAI](https://www.governance.ai/research-paper/information-hazards-in-races-for-advanced-artificial-intelligence)). Here he gets the finding itself, which is another matter.

## The canon

The line about Johnny's limits with people isn't tested here. "He trusts most what he thinks he knows well" is: it holds for Mr X as it did for Johnny in round 114.
