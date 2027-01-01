# Round 82: does Armand learn when a check is worth ordering? (sense of control)

**Failed, 7 of 19.** 1,600 new worlds (105302 to 106901). Repeated from scratch with the same result (f40d16b59bdc0dab). By the rule set beforehand the dial does not go in now. But the round doesn't show that the dial is worthless. It shows that our way of learning is too weak to find it.

**What he learned.** Three of the four searches ended on the same habit: check every finding that Jacques warned about, in every week, whether or not checks work that month. It meets the mandate (65 wrong findings in use per 1,000, limit 70). The fourth checks nearly everything and does 60 per 1,000 worse. All four hear the weekly reports and hardly use them: another report changes 0.2% of his choices, where 5% was asked, and better news about checks makes him check slightly less, not more.

| Per 1,000 findings | Start 0 | Start 1 | Start 2 | Start 3 | Mean |
| --- | --- | --- | --- | --- | --- |
| Right weeks against shuffled, money | -0.08 | -0.09 | -0.04 | 0.02 | -0.05 [-0.10, 0.01] |
| Right weeks against shuffled, fewer wrong uses | -0.08 | -0.10 | -0.08 | -0.01 | -0.07 [-0.08, -0.05] |
| Hearing against never having heard, money | 0.37 | -0.46 | 6.83 | -0.91 | 1.46 [1.21, 1.72] |
| Return | 685.7 | 745.6 | 745.8 | 745.5 | 730.6 |

**Gate 3 passed for the wrong reason.** The whole gain from hearing comes from start 2, where the search without reports happened to end on a worse policy. Take the reports away from the finished policies and nothing changes (0.01). That comparison mostly measures luck in the search. Its interval covers only the worlds, not the searches.

**Would listening have paid? Yes, a little.** Tried afterwards on 160 test worlds with rules written by hand, so this is a diagnosis and not a result:

| Rule | Wrong findings in use | Return |
| --- | --- | --- |
| Check every warned finding, every week (what he learned) | 62.6 | 749.4 |
| Check warned findings nearly always, less when the reports are bad | 66.4 | 758.1 |
| The same rule with the reports shuffled | 69.2 | 756.3 |
| Check a fixed share of warned findings, reports ignored | 65.9 | 753.2 |

At the same safety, listening is worth about 4 per 1,000, half a percent. The habit he learned leaves 3 wrong findings of the mandate unused, and the search never found out what to do with them.

**Why the search missed it.** It starts from zero with 39 weights, 10 generations and 40 candidates. Always checking warned findings is a large, easy gain that nearly fills the mandate. What the reports add on top is half a percent, and four weights that do nothing for most candidates are drowned out by the other 35.

**The other two objectives.** Without a mandate he doesn't use the reports at all (0). With credit for wrong findings the money effect turns slightly negative (-0.04) and the safety effect slightly positive (0.07), the directions that the arithmetic had predicted, but far too small to matter.

**The trial beforehand was not enough.** It asked whether he sometimes checks and sometimes goes ahead. He does, by the same rule every week. It should also have asked whether the learner can find a use of the signal that we know is there.

**For round 81.** Its main result stands, because there one simple rule beats the others by about 90. What it says about prices 3.8 and 5.5 ("being wrong costs only 0.5") describes the policies that this same search found, and may understate it.

**Before any other dial.** The learner comes first. It has to recover a use of the signal that was planted, on test worlds, before the next pass marks are frozen. And the two sides of a comparison should start from the same finished policy, so that luck in the search is not counted as the worth of a signal.

**The director's pair.** World 105302, day 7. Jacques has warned him about a safety-critical finding. After one failed and one passed test he doesn't know what a check is worth (50%) and goes ahead. With the reports from another month (two failures, 30%) he checks instead, and the check finds nothing. The finding was shaky but right, and nobody is hurt either way. He checks when the news about checking is worse. That is the learned quirk above and not something to build a scene on.

**Skipped:** the rehearsal on the two smoke worlds. The unit tests and the trial had already run the same code. 35 catastrophes over all worlds; nothing is claimed about them.
