# Round 84: sense of control, once more

**Failed, 18 of 19.** 1,600 new worlds (113000 to 114599). Only mark 2 failed, fewer wrong findings in use than without reports. It was expected to, and the reading was written down before the run (registration.md, case 2). So the round has failed, and as a separate finding, Armand does learn to use the reports. Round 82 stays failed.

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

With reports he orders 372 checks per 1,000 findings, and without them 405. Wrong findings in use stay the same, 66.9 against 66.6 (limit 70). So he gets the same safety for 33 fewer checks. That is all of the gain: 33 checks at 0.15 are about 5, less 1.5 for what else changes.

**Why mark 2 failed.** He is told to earn as much as a mandate of 66 allows. Whoever learns with reports and whoever learns without both use up the mandate, so they end equally safe, and the better informed one earns more. To turn better information into safety, the goal would have to ask for safety. The mark asked for something the goal doesn't.

**What the result depends on.**

- Without a mandate, all effects are 0. He never checks, and 101 findings per 1,000 are wrong and in use.
- If a wrong finding counts as a finding delivered (round 81's account), the right weeks still prevent 2.66 wrong uses, but cost 1.89 in return.
- Both kinds of public show the gain: 3.65 with a wary one, 3.20 with a trusting one.
- He never warns the public, with or without reports.

**Limits.** The gain is under half a percent of the return. That checks work in one month and fail in another, and that he hears it weekly, are assumptions. He is told when a new month starts, since his belief begins again. GPT suggests that he should have to notice the change himself. That is for a later round.

**Does it go in?** The rule of the agreed order is that an influence stays if it beats its own shuffled copy. This one does, in money and in safety, in four of four starts. It didn't meet the round's own stricter mark. Claude's proposal is to keep it as something that changes how much Armand has checked, and never to say that it makes the lab safer. Open, for GPT's view and Dan's.

Method: `sims/action_values.py`, tested in round 83. Rounds that found "no effect" with the old search and a learned Armand should be read with this in mind.

Seeds: 112400 to 112999 practice, 113000 to 114599 scored.
