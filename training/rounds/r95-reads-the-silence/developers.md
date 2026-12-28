# Round 95: reads the silence

**Passed, 8 of 8, and reproduced (d84a3ab010fbc025).** Somebody is said to be looking into the harm, and Johnny hears nothing. In round 94 he never learned from what doesn't happen. Here he does (`sims/reads_the_silence.py`, 400 new worlds). The design is GPT's.

A review is quick (it ends the harm in 40% of the weeks), slow (3%) or taken on by nobody. He can't see which. Every week that the harm goes on, a message may come. What silence means depends on the office, and he knows its ways from 40 earlier cases: one reports when somebody is on it, one writes just as often whatever happens, one writes only when it is stuck. He plans exactly, over his belief. Marie and the questions for a name are left out, since round 94 found that they hardly touch when he starts.

## Findings

If nobody has taken it on, and the office is one that reports:

| Johnny | Weeks of harm in the first year | Idle weeks before he starts (of 20) |
| --- | --- | --- |
| Keeps his first belief | 37.1 | 13.5 |
| Counts the weeks | 16.5 | 5.5 |
| Also reads the silence | 12.7 | 3.8 |
| Knows from the start | 11.0 | 2.5 |
| Reads the messages of another case | 19.5 | 6.3 |

- **The clock does most of it.** Counting weeks saves 20.7 weeks of harm, reading the silence 3.8 more. GPT warned of this beforehand, so the two stand apart.
- **He does read it.** In the same fourth week 84% work on it after silence, and 28% after four messages.
- **He knows that silence can be good news.** Where an office writes only when it is stuck, 17% work on it after the same four silent weeks.
- **It is worth little to him:** 0.10 more than the calendar, 0.24 more than messages of another case. Over all cases together reading saves others 0.7 weeks.
- **Messages that belong to another case do harm.** Then he does worse than with a calendar alone.

## Written down before the run

Held: where messages mean nothing, reading is worth nothing (−0.01). He almost never asks whether anybody is on it (under 1%), because the truth is worth less to him than the price we put on asking. An impatient Johnny (0.9) loses the mark on the clock. Over all cases reading saves others about half a week: it is 0.7, and we set no mark on it.

## What it depends on

It holds for how much the harm weighs, what a repair costs him, how many cases he has seen, how slow the slow review is and how much knowing why helps. If a quick review ends the harm in 60% of the weeks, the worth of reading over the calendar is unclear (0.07).

## Limits

- **That his belief falls with silence is how he is built.** The finding is what it changes and what it is worth.
- He knows for certain how fast a quick and a slow review are, and that an office keeps its ways.
- The price of asking is made up. If asking were nearly free, he might ask. We didn't score that.
- He stops learning after 20 weeks.
- Nobody deceives him. A message that is meant to calm him would work like one from another case, which is our reading and not a test.
- The first start of the scoring was stopped by our own time limit before it gave any result. It was started again unchanged.
- The marks were set after trials on seeds 112600 to 112999.
