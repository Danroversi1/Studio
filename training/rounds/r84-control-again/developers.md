# Round 84: sense of control, once more

**Failed, 18 of 19.** 1,600 new worlds (113000 to 114599). Repeated from scratch with the same result (4a714e7ab11b49e9). Only mark 2 failed, fewer wrong findings in use than without reports. It was expected to, and the reading was written down before the run (registration.md, case 2). So the round has failed, and as a separate finding, Armand does learn to use the reports. Round 82 stays failed.

**What he learned, in all four starts.** He checks findings that Jacques warned about and no others, with or without reports. The reports decide how many of those. On 200 used worlds (110000 to 110199, start 0, a description and not a result):

| Share of warned findings he has checked | Without reports | With reports |
| --- | --- | --- |
| When recent checks caught the mistake | 93% | 100% |
| When they mostly missed it | 93% | 66% |

**What it is worth**, per 1,000 findings:

| | Mean | 95% over worlds | Starts 0 to 3 | Round 82 |
| --- | --- | --- | --- | --- |
| Return, reports against none | 3.42 | 3.03 to 3.80 | 3.73, 3.46, 3.18, 3.31 | 1.46, from one bad start |
| Return, right weeks against shuffled | 0.76 | 0.44 to 1.09 | 1.02, 0.61, 0.72, 0.70 | -0.05 |
| Fewer wrong uses, right weeks against shuffled | 2.66 | 2.49 to 2.83 | 2.77, 2.59, 2.66, 2.61 | -0.07 |
| **Fewer wrong uses, reports against none** | **-0.26** | -0.43 to -0.09 | -0.06, -0.44, -0.19, -0.34 | |
| Choices another order of reports changes | 8.0% | 7.8 to 8.2 | 8.4, 7.7, 7.9, 7.9 | 0.2% |

With reports he orders 372 checks per 1,000 findings, and without them 405. Both keep to the mandate (limit 70), but with reports slightly more wrong findings are in use, 66.87 against 66.62. The difference is small and the same way in all four starts. So he orders fewer checks, earns more, and the lab gets a hair less safe. 33 checks at 0.15 are about 5, less 1.5 for what else changes.

**Why mark 2 failed.** He is told to earn as much as a mandate of 66 allows. Whoever learns with reports and whoever learns without both use up the mandate, so they end about equally safe, and the better informed one earns more. To turn better information into safety, the goal would have to ask for safety. The mark asked for something the goal doesn't.

**What the result depends on.**

- Without a mandate, all effects are 0. He never checks, and 101 findings per 1,000 are wrong and in use.
- If a wrong finding counts as a finding delivered (round 81's account), the right weeks still prevent 2.66 wrong uses, but cost 1.89 in return.
- Both kinds of public show the gain: 3.65 with a wary one, 3.20 with a trusting one.
- He almost never warns the public (start 0: 0.01 per 1,000, the others none), with or without reports. Don't read that as his character. The reports have no weight in the choice to warn, by round 82's design, and a warning brings him little in this account.
- **The same policy with its reports taken away** (GPT pointed this out) orders 57 more checks, earns 6.4 less, and has 2.6 fewer wrong findings in use.

**Limits.** The gain is under half a percent of the return. That checks work in one month and fail in another, and that he hears it weekly, are assumptions. He is told when a new month starts, since his belief begins again. GPT suggests that he should have to notice the change himself. That is for a later round.

**Decided by Dan on Dec 27, 2026: it stays, as a trait.** He asks for fewer checks when recent ones missed mistakes, and we never claim that this makes the lab safer. The round itself stays failed. What the decision had to settle:

Two things written before the run point different ways. Round 83's registration says that sense of control is out if this repeat fails, and it failed. The rule of the agreed order says that an influence stays if it beats its own shuffled copy, and this one does, in four of four starts. Round 84's registration foresaw this case but didn't settle admission. GPT and Claude both recommend a narrower form: Armand's confidence that another check will make a difference, as something that changes how much he has checked, with no claim about safety. There is no further attempt in either case.

Method: `sims/action_values.py`, tested in round 83. Rounds that found "no effect" with the old search and a learned Armand should be read with this in mind.

**For the next rounds**, from GPT's review: say beforehand whether an influence should pay in money, in safety or in both, with a limit on what the other may lose. Let the choice to warn see the signal and the price of a wrong use, before any influence that works through the public is tried. Test the learner on a signal that pays later, before the crash.

Seeds: 112400 to 112999 practice, 113000 to 114599 scored.
