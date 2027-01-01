# Round 83: can the learner learn to listen?

Written before the run. A test of the learning method. Its numbers are invented, and it says nothing about Armand.

Round 82 failed because its search never found a use for the reports, while a rule written by hand did. Before any other
influence is tried, the learner has to show that it finds a signal that is there and ignores one that isn't.
GPT designed the fixture and its marks. Claude changed the learner, added the strict mandate, and wrote the code.

## The learner

`sims/action_values.py`. It tries every choice at random, several times on the same finding, and fits what each choice
brought in return and in wrong findings used. A price on wrong uses, found by twelve halvings between 0 and 8, keeps it
to the mandate. The learner without reports sees the same tries, and only the four belief columns are left out.

This replaces the plan GPT was asked about, to finish a policy without the reports and then go on searching from it. On
round 82's lab that found nothing. GPT's safeguards for it still hold where they apply: the four belief weights
of the learner without reports are exactly zero, both sides share every random draw, and the budget is fixed.

## The test

One finding in five carries a warning, and half of those are wrong. A correct finding in use brings 1, a wrong one costs
0.64, a check 0.15. A check works in 0.25 or 0.75 of cases, by four-week blocks. One report a week, heard before he
decides, as in round 82. Everything else he sees means nothing. All chances are worked out, none drawn, on
600 worlds the learner never saw. The best plans, by hand:

| | Return per 1,000 | Wrong uses per 1,000 |
| --- | --- | --- |
| Without reports: check every warned finding | 838.000 | 50.0 |
| With them: check when belief is at least 0.5 | 841.896 | 63.9 |
| With them, at most 60 wrong uses: check from 0.375 | 840.725 | 56.6 |

The last is the best plan with one cut-off. A plan that mixes two cut-offs can do a little better.

- **planted**: as above, mandate 66.
- **reversed**: the sign of his belief is turned round.
- **tight**: planted, with a mandate of 60, so that the price of a wrong use has work to do. Claude's addition.
- **noise**: reports from an unrelated calendar.

## What counts as passing

Each of four starts must meet every mark, with its whole 95% interval over worlds. There are 104 marks.

- planted, reversed: at least 80% of the 3.896 gain (3.117) over the learner without reports and over its own reports
  in another order; return at least 841.117; at most 66 wrong uses. Without reports: at least 837.6, at most 66.
- tight: the same with 80% of 2.725 (2.180), return at least 840.180, and at most 62 wrong uses. The two above 60 are
  for the step from practice to new worlds, as 66 and 70 were in round 82.
- noise: gain and order effect both within 0.39 of zero, return at least 837.6, at most 66.

Round 82's search is run on the same test for comparison, on 200 practice worlds. It has no mark.

## What was already known

The learner was built on worlds 90000 to 90599 of round 82's lab and on 110000 to 110599 of this test. There it reached
nearly all of the gain, and with the strict mandate 60.3 to 60.9 wrong uses. The limit of 62 was set after seeing that.

If it passes, round 82 is run once more on new worlds, with its design and all its marks as they were and only the
learner changed. If that fails, sense of control is out. GPT points out that mark 2 of round 82 (fewer wrong uses than
without reports) can fail even for a perfect learner, which may spend spare safety on money. If so, both will be said.

Seeds: 110600 to 111799 practice, 111800 to 112399 scored.
