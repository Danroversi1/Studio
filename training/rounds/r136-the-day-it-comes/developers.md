# Round 136: the day it comes

**Passed, fourteen marks out of fourteen, on 40 new lives (seeds 140648 to 140687).** Dan chose the day and the six years, GPT's objections shaped the question, program and numbers are Claude's. It describes the simulator and not real people.

## What was asked
Six years after Mr X's repair four places in five stand still. The fifth works. Eight in a hundred ask to be let in: the fragile, who live only as long as something runs, and the menders. Nobody knows how many the fifth can bear before it stops for everybody in it, or how long the event will last. Those at the door know from 40 earlier places what is usual, and that readings there told the truth. Here they do too, or they always show what is usual, until it gives way.

## Results
Deaths in 100 of everybody. "Refused" died outside while the fifth still worked, "after" died outside once it had stopped.

| | Own people | Guests | Refused | After | All | The fifth stops, of 100 |
| --- | --- | --- | --- | --- | --- | --- |
| Nobody let in | 0.41 | 0 | 3.54 | 0 | 3.95 | 0 |
| All who ask | 0.78 | 0.09 | 0 | 2.77 | 3.64 | 78 |
| Best fixed number | 0.50 | 0.48 | 0.33 | 0.66 | 1.96 | 19 |
| Watching true readings | 0.43 | 0.41 | 0.78 | 0.15 | 1.77 | 5 |
| the same, menders first | 0.44 | 0.07 | 2.18 | 0.22 | 2.91 | 10 |
| Readings always show the usual | 0.54 | 0.33 | 0.69 | 0.92 | 2.47 | 38 |
| No readings, and they know it | 0.49 | 0.47 | 0.36 | 0.64 | 1.96 | 18 |
| Usual readings, tested just before | 0.46 | 0.43 | 0.27 | 0.35 | 1.51 | 21 |
| Usual readings, tested six years ago | 0.54 | 0.35 | 0.62 | 0.89 | 2.39 | 38 |

- **Care doesn't help.** With readings that show the usual, the best of four levels of care saves 0.02. Being more careful trades those who die after it stops for those who are refused.
- **Such readings are worse than none** by 0.51. Whoever has none lets in fewer and stays there. Whoever trusts them becomes surer every week.
- **Doubt from the start** costs 0.04 where readings are true and saves 0.22 where they aren't.
- **A fresh test saves 0.96, one with half as many as ask 0.79, one six years old 0.09.** That a test goes out of date by a tenth a year is our number. At a twentieth an old one saves about 0.2 (practice lives).
- **Watching hardly beats counting.** A well chosen number that never changes costs only 0.19 lives more.
- **Who comes first is not the hard question.** Menders first costs 1.14 more.

## What it rests on
Every direction holds in all 17 variations; some sizes fall under their mark.
- Usual readings cost 0.44 if a reading is twice as far off, 0.47 if places differ half as much (mark 0.5).
- They are worse than none by only 0.27 if a place can usually bear half or twice as many (mark 0.35).
- If it can usually bear twice as many, letting all in costs 0.90 (mark 1.3) and a fresh test saves 0.66 (mark 0.7).
- Unclear against the mark: a fresh test if places differ half as much (0.72) or the fragile die half as fast (0.70), and worse than none if they die half as fast (0.34).

## True by construction
- There is a limit, one guest too many stops it for everybody, and it stays down.
- Readings that show the usual mislead whoever takes them for true. The size, that care doesn't help, and that they are worse than none wasn't put in.
- A test finds the limit, harms nobody and costs nothing. So nothing is said about whether it was worth making.
- The event comes. Nothing is said about how likely it is.

## Not in it
The five characters and who decides; people who push in; readings that come late instead of never; Mr X changing the place while it runs; guests who have to leave again. The canon line on Johnny's limits with people isn't touched by this round.

Two earlier sums (who comes first; learning when to test) were stopped before a round. GPT pointed out that "deaths" in the first one included other suffering; here they are counted apart.

## Checked afterwards (GPT's objection, gpt-at-the-door.md)
12 practice lives (110020 to 110031), readings that always show the usual, nine levels of care from one in a million to 0.4 a week, and the fragile dying half or twice as fast.
- From 0.001 to 0.1 deaths differ by at most 0.09. Still more care makes it worse, and so does much less. So care doesn't help **as long as it is care in reading the screen**.
- **A number fixed beforehand, which the screen can't change, does help:** with two to three guests 0.22 to 0.65 fewer deaths than the best level of care.
