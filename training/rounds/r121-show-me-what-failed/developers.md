# Round 121: show me what failed

**Passed, 10 of 10, and reproduced (14dd58f1aadbae7b).** The race of round 118, a Mr X who learns from a table of his own past, and a president who can prove more or less (`sims/show_me_what_failed.py`, 600 new lives). Mr X has a repair in mind. Three things can be true of the failure: that very repair was already in it, an earlier version failed, or it had nothing to do with it. The design is GPT's; the numbers and the code are Claude's.

## How often he uses it at once

| What reaches him | His repair was in it | An earlier version failed | Unrelated failure | His repair was in it, and he has no rival |
| --- | --- | --- | --- | --- |
| Nothing, he finds it by himself | 100% | 100% | 100% | 96% |
| The government's word | 89% | 89% | 89% | 34% |
| Papers that he can check | 74% | 91% | 96% | 29% |
| The page itself | 59% | 89% | 98% | 16% |

## A second accident, if his repair had already failed

| The president | On the whole | If Mr X is nearly there by himself (70% or more) |
| --- | --- | --- |
| Keeps it | 46% | 77% |
| Warns him | 49% | 71% |
| Shows papers | 41% | 60% |
| One trial under watch | 16% | 33% |
| Shares the page | 55% | 55% |

## Findings

- **Better proof changes his mind more than what he does.** The page takes away 78% of his doubt about what failed. He still uses it at once in 59%.
- **What keeps him going is mostly the race.** Without Armand it would be 16%. Of the 74 in 100 who go ahead with papers in hand, having no rival alone would stop 17, being sure alone 8, either of the two 28, only both together 12, and neither 8.
- **There is now a reason to share the page, but only as second best.** If no trial can be had and his repair had failed, the president shares it in 30% of the lives, and always with a man whom it reaches: it would stop him from going at once at least half of the time. With a trial on the table the president shares it in under 1%.
- **How near he is hardly changes that:** 33% if he is nearly there. What counts is whether the page would move him.
- **On the whole sharing is worth little:** 1.2 fewer accidents in 100 without a trial, 0.1 with one.
- **Proof also reassures.** Papers that show an unrelated failure make him go 7 points more often, which is right. Papers that show an earlier version make him go 2 points more often, which isn't: that does harm three times as often.

## GPT's three marks

1. **Half of the doubt gone:** the page does it (78%). Papers miss it (47%).
2. **At least 5 points less unsafe use, at most 2 points of useful use lost:** the page does it (10 points less, nothing lost). Papers miss it (3 points).
3. **Sharing beats the best of the other four:** no, while a trial can be had. Without one it does, by 1.2 points. This was written down before the run.

The plain table that GPT named as the strongest rival is what our Mr X uses.

## What it depends on

| Assumption | If it changes |
| --- | --- |
| Papers settle nothing in 40% | At 5% sharing has no reason left (4%). At 80% papers are no better than the word. **So the reason to share is exactly what the papers have to leave out** |
| What is left for the second: 0.3 | At 0.7 he goes ahead with the page in 36%, not 59% |
| The finding is worth 3, harm costs 5 | At 8, or if harm costs 2, he goes ahead with the page in about 90% whatever he sees. If harm costs 20, in 9% |
| He is caught in half of the cases | At one in ten the trial is 14 points worse than sharing |
| He has met 30 of each kind of proof | With 5 papers are worth no more to him than the word |
| A proof is right in 95% if it settles it | At 70% the page takes away only a quarter of his doubt |

## Limits

- That his own repair does harm in 90% if it was already in it is our number. In his past such cases did harm in half, so he expects 42% even if he is sure. He can't know how bad this one is.
- The president knows what failed and how such a man would act. Round 119 showed what it costs if the president doesn't.
- Armand knows what failed too. Both race with that.
- If two choices are equally safe the president takes the more careful one. That is part of why the president never shares with a man whom the page doesn't reach.
- No votes, no advantage for the country, no leak, no other party, and the agent has no interests of his own.
- That the race settles in the same place from any beginning is tested (`tests/test_show_me_what_failed.py`).

## The canon

"Nobody could have understood it" holds: he never understands it, he only learns that his repair isn't new. The line about Johnny's limits with people isn't tested.

## Corrected after GPT's review

The registered result stays as it is. These points change what may be said about it.

- **A fault in the scoring of the trial, and it is ours.** If Mr X declined the trial, the second accident was reckoned from what he does on average over all he might have been shown, not from the very evidence that made him decline. Whether he goes on although the trial failed was left out too. Done rightly, on the same 600 lives, the trial leaves 17.3 second accidents in 100 instead of 16.4 if his repair had failed, and 8.0 instead of 7.8 over all. It still beats sharing (54.7) by 37 points instead of 38, and the president picks it in 83% instead of 84%. No mark changes its verdict.
- **The race had settled.** We had tested that on one made-up population with 400 steps, while the scored lives use 80. On 90 of the scored lives 400 steps give the same numbers to two decimals.
- **The reason to share is mostly our input.** Papers that settle nothing in 40% against 5% for the page give the page its advantage. That his repair fails in 90% while such ones failed in 50% makes him so easy to surprise. What was learned is how much that difference changes what he does under a race.
- **The president knows Mr X too well here:** what he believes, how he reacts to proof, and which repair failed. That the president shares only with men who would listen comes from that. Say "if the president understands Mr X very well". Round 119 gives reason to doubt it.
- **More than one way stops the same man.** Of the 74, having no rival stops 45 and being sure stops 36. 28 of them are the same people.
