# Round 90: what he signed

**Passed, 14 of 14.** Johnny finds in the log that the agents dropped the warning and that he signed. Then he runs the approvals for 40 weeks. Does he learn what went wrong? The design is GPT's, and so are most of the marks (`sims/what_he_signed.py`, 200 new Johnnys). In truth summaries lose 12% of the warnings. The agent isn't to blame.

He learns by Bayes' rule about four possible causes: this agent, the other agent, summaries, such work in general. Every week he does what is worth most by what he believes. Knowing, paying and doing are scored apart.

| What the lab lets him see | Knows just where to look | Guards against what isn't broken | What his wrong ideas still cost |
| --- | --- | --- | --- |
| One agent, all by summary | 25% | 75% | 0.52 |
| Two agents, all by summary | 33.5% | 66.5% | 0.50 |
| The same, and the log says why the warning was missing | 68.5% | 31.5% | 0.17 |
| **Two agents, and a quarter of the work with the full record** | 97.5% | 2% | 0.02 |

(At the start his wrong ideas cost him 1.50.)

## Findings

- **How much he learns depends on what the lab shows him.** On equal evidence, ten lines a week, contrast still brings 52 points more. As little as a tenth of the work with the full record brings 58.
- **A stronger sense of duty doesn't teach him.** Where everything comes by summary, a duty of 0.75 and not 0.10 gives him 70% more warnings to trace, and he knows no better (+2 [−1, 5.5]). His wrong ideas then cost him nearly twice as much (0.96 against 0.50), because he pays to guard everything.
- **He can find another cause.** When the agent is to blame, 96.5% find that and nobody blames the summary. Seeing two agents is enough for it (98.5%).
- **Knowing isn't acting.** In the lab where nearly all know, 35.5% would pay for no comparison at all. With perfect knowledge 34% would still not, because they don't give the lines enough weight.
- **A colleague's signature can teach him as well** (98.5%), if he gives his own next lines real weight (duty 0.5). At 0.10 he hardly looks, and 55% know.

## What is arithmetic and not a finding

With summaries only, "summaries lose warnings" and "everything does" predict the same, so no amount of work separates them. A test checks that. The round measures the rest: whether he comes to look, how fast he learns under his own workload, whether it carries over to new work, and what it saves him.

The five histories are reported without a mark, because their order follows from how we wrote responsibility. All were run in the mixed lab. Share who know: removed it himself 99.5%, had an indication 100%, noticed nothing 97.5%, changed after he signed 94.5%, a colleague signed 55%.

## What it depends on

| Assumption | If it changes |
| --- | --- |
| Comparing costs 1 a week | At 2, 62.5% know, and the first mark is lost |
| Summaries lose 12% of the warnings | **At 5% contrast brings nothing (−2).** Too few losses to see, and guarding against them hardly pays |
| Duty towards the next lines is 0.10 | No change from 0.10 to 0.75 where he sees full records |
| How much is his: anywhere between "I signed" and "could I have prevented it?" | Follows Malle and others' path model of blame, as GPT reports it. The numbers are ours |

## Limits

- He traces perfectly and never tries something just to find out. GPT worked out that he would need about 16 intact warnings before his decision moves.
- He starts out taking the causes for possible at all. A Johnny who never thinks of the summary isn't in here.
- Shame, telling, repair, and whether others know are not in here. They are next.
- The marks were set after two trials on seeds 110000 to 110599.
