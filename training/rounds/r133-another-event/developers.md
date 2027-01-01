# Round 133: another event

**Passed, twelve marks out of twelve, on 100 new lives (seeds 140342 to 140441).** Dan's question, Claude's program and numbers. A second run gave the same numbers (43851d401f5cd5b6). It describes the simulator and not real people.

## What was asked

Dan, December 29, 2026: "I want to see sims of what if he solves it, but the future has another event non explicable" and "what if he does not solve it". Both futures begin with the same histories of round 132 in which the page reached Mr X, and last four years. In the same month of both something comes that nobody can explain. It is played with two causes, the thing itself and something else, which look the same to everybody at the time. Every three months they leave the thing in use or order it out.

## Results

Harm in months: everybody being hit for a month, as reliant as at the beginning.

| | Harm | With the good counted | Still in use at the end |
| --- | --- | --- | --- |
| He solves it, nothing comes | 0.1 | -37.1 | 99% |
| He solves it, it comes from the thing | 82.7 | 65.3 | 72% |
| He solves it, it comes from somewhere else | 88.5 | 71.4 | 75% |
| He doesn't, nothing comes | 31.8 | 28.8 | 7% |
| He doesn't, it comes from somewhere else | 60.0 | 57.2 | 24% |
| Solved, a fifth kept able to do without it, nothing comes | 2.2 | -26.9 | 80% |
| the same, it comes from the thing | 51.7 | 38.6 | 47% |
| the same, it comes from somewhere else | 77.2 | 65.8 | 58% |

- **Solving it is right if nothing comes** (65.8 months better), and the worse world if something does (50.9 more months of harm than if he had failed and nothing had come).
- **The first harm is larger the longer it was quiet**: 1.86 times as large after two years as in the first half year.
- **Suspicion fades.** His repair had been the cause in 46 of 100 such events in the first half year, and in 18 after two years. They learn this from histories whose cause came out only later.
- **Nobody can tell the causes apart**: how many order it out differs by 0.4 in 100.
- **Ordered isn't out.** 90 of 100 order it out at some time, and 72% of the places still have it at the end.

## GPT's four futures, and what makes the difference

GPT proposed, before seeing any result, to compare what the event adds in each world (gpt-another-event.md): (88.5 - 0.1) - (60.0 - 31.8) = 60 months. It also named what could make that an artefact. We checked on eight practice lives, with the event in month 25, by setting the worlds equal just before it. This was done after the result and isn't scored.

| Harm from month 25 on, event from somewhere else | Solved | Not solved |
| --- | --- | --- |
| As they are | 87.0 | 26.3 |
| Same reliance (2) | 59.9 | 41.0 |
| Same reliance and same spread | 60.2 | 62.4 |
| The same, and nobody hit just before | 60.2 | 60.5 |

- **So all of it is reliance and spread.** Given both, the event does the same harm in both worlds. Nothing about his having succeeded matters by itself, and nobody in the program trusts him more for it. That is round 134's question.
- Before the event the solved world relies 2.9 on it, and 99% of the places have it. In the other it is 1.3 and 26%.
- Harm for each person hit isn't lower in the solved world because more are hit: an event from somewhere else hits everybody in both.
- **It is not repaired in time.** After four years the solved world still has 3.0 months of harm a month, and the other 0.9. A longer calendar would make the gap larger.

## What it depends on

| | Solved and hit, against unsolved and quiet | Late against early |
| --- | --- | --- |
| As scored | 50.9 | 1.86 |
| Twice the hands | 52.5 | 1.86 |
| Four times the hands | 24.6 | 1.87 |
| Nobody relies on it more with time | 4.3 | 1.00 |
| They rely on it twice as fast | 50.8 | 1.45 |
| At most twice as much as at the beginning | 26.9 | 1.39 |
| At most five times | 88.1 | 2.78 |
| It does less good (0.2) | 50.8 | 1.86 |
| It rarely comes again (0.02) | 35.9 | 1.86 |
| Events from elsewhere three times as often | -26.5 | 0.64 |
| Being hit isn't worse when nobody does without it | 25.6 | 1.87 |
| Such faults half as often | 51.2 | 1.86 |

The finding needs growing reliance above all. If such events are common, people take the working thing out at once, and it turns round. How many places still have it at the end falls quickly with more hands: 72%, 34% with twice as many, 2% with four times.

## True by construction

- **The event is forced.** This says what happens if it comes, and nothing about how likely it is. It would have to be 82 in 100 for solving to be the worse choice, and that number moves between 63 and 100 with our assumptions.
- It hits everybody who lives with the thing. What he didn't solve comes again. Nobody repairs any more in either world.
- Reliance grows with good months, up to three times as much as at the beginning, and never falls.
- Whether there is something behind "somewhere else" isn't asked, and no field of the program holds an answer.
- All of them decide as one careful person. There is no Johnny, Armand, Marie or Ilya in this round.

What was changed in the trials before registration is in separately.md.

## Correction, December 29: people come to rely on it too fast here
Reliance grows by 15% a month in this round. GPT pointed out that real cases are far slower, and it is so: hospital records in the United States (9% in 2008, 76% in 2014, healthit.gov) and smartphones (35% in 2011, 81% in 2019, Pew) give about 1.6 to 4.8% a month. The marks and the comparisons inside the round stand, but its four years are not four real years. On 4 practice lives, harm in the 24 months after an event from elsewhere, had he solved it:

| growth a month | 1 year | 2 | 4 | 6 | 8 | 12 |
|---|---|---|---|---|---|---|
| 2% | 41 | 48 | 58 | 67 | 74 | 83 |
| 3% | 44 | 53 | 67 | 77 | 83 | 89 |
| 5% | 50 | 62 | 80 | 86 | 89 | 90 |
| 15% (this round) | 73 | 87 | 90 | 90 | | |
