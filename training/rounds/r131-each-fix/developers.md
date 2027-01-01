# Round 131: each fix

**Passed, eleven marks out of eleven, on 100 new lives (seeds 140138 to 140237).** A second run gave the same numbers (adb688bc94d7a8e1). **One reading of ours fell after GPT's review: that Mr X takes it out because he has seen enough. See the audit below.** Dan's direction, GPT's rule and comparisons, Claude's program and numbers. It describes the simulator and not real people.

## What was asked

Dan: "as they try to fix the problem, the consequences are more catastrophic." GPT's rule for it: each repair truly solves its problem, and its success prepares the next, larger failure. Does that come out if nobody writes it in?

Johnny's lab, Armand, the government and Mr X are asked one after the other whenever something is broken. Each may leave it, repair it where it is, repair it nearly everywhere after a small trial or at once, take it out of half of the places, or take it out everywhere. All have learned from many earlier problems, 15 in 100 of them beyond everybody.

## Results

The same worlds, lived through in different ways. All of them are beyond everybody. One month of harm is everybody who relied on the thing at the start being hit for a month, while others still have something else to turn to.

| | Months of harm | Worst moment at least as bad as everybody being hit |
| --- | --- | --- |
| Taken out at once | 1.4 | 0 in 100 |
| No repair allowed, taking it out is | 1.9 | 0 |
| Everybody does nothing | 3.3 | 0 |
| At most one repair | 4.9 | 11 |
| At most two | 7.8 | 26 |
| At most three, or as many as they like | 8.6 | 29 |

| | Asked, in 100 | Uses a repair | At once, without a trial | Takes it out | The repair solves its problem | How many the next failure hits |
| --- | --- | --- | --- | --- | --- | --- |
| Johnny's lab | 100 | 100 | 0 | 0 | 75 | 0.92 |
| Armand | 67 | 100 | 61 | 0 | 75 | 1.07 |
| The government | 48 | 35 | 24 | 65 | 75 | 1.11 |
| Mr X | 13 | 5 | 0 | 95 | too few | too few |

The first failure hits 0.2. A value above 1 means more than everybody who relied on it at the start.

## Findings

- **It gets worse with each of the first three repairs that are allowed, in the same worlds.** The first adds 3.0 months, the second 2.9, the third 0.7. A fourth adds nothing, since hardly anybody uses one.
- **Three in four of the repairs do what they were made for.** What fails later is something else, which nobody could see in a small trial.
- **They aren't fools.** In ordinary problems the same people gain 9.7 months over doing nothing, with the good it does counted. They do here what had been right nearly always.
- **They stop trying it out small.** The lab always does. Six in ten Armands don't, because by then a month of waiting costs more.
- **Who takes it out matters most at the start:** 1.4 if the lab does, 4.9 if Armand does, 7.8 for the government, 8.6 for Mr X, which is no better than letting him choose.
- **Whoever is asked last takes it out, in 95 of 100.** That is the place and not Mr X (see the audit). Johnny's question has nothing left to change there (0.01). In round 130 it did, because there was only one repair and he wanted to use it.
- **Ilya's warning helps a little** (0.8 months), mostly by making the government take it out sooner.
- **With the good counted, the disaster comes out close to doing nothing** (3.1 and 3.0). We set no margin beforehand within which we would call them equal. So we say that the harm and the worst moment grow. We don't say that repairing wasn't worth it.

## GPT's reasons to withhold it

| Reason | Here |
| --- | --- |
| It vanishes in matched worlds | No. The random draws are the same for every way |
| It holds only for worlds that needed more repairs | No. Every world is counted |
| It comes from counting longer | No. The calendar is the same |
| It vanishes if they can get out | No. They always can |
| The danger is raised with each attempt | No. The chance of a hidden fault is the same each time |
| They chose badly by their own lights | No. Somebody who knows does no worse than any other way (1.4) |
| It needs one assumption | **Partly.** See below |

## Audit after GPT's review

GPT couldn't see the program and asked six things. We reckoned them on 40 practice lives (110000 to 110039), with the program unchanged.

**Does a repair that works make the end worse?** Yes. Each repair is compared with the same world in which nobody may use another one from that moment on, but everybody may still take it out. In 100 worlds in which it was used:

| | Later harm lower | Higher | On average |
| --- | --- | --- | --- |
| The second repair works | 30 | 45 | +3.9 months |
| The second repair fails as such | 0 | 25 | +5.5 |
| The third works | 30 | 45 | +4.3 |
| The third fails as such | 0 | 25 | +5.3 |

So six in ten of the later repairs that did what they were made for made the end worse. The first always does, whether it works or not, because taking it out at the very beginning costs so little.

**Does the same fault do more damage later?** Yes. If everything that has the repair fails at one blow, eight months of it cost 1.8 when Johnny's lab is asked, 9.0 at Armand, 14.1 at the government and 15.8 at Mr X. The fault is the same, and what has changed is what they built on it. So it isn't only that there are more chances for something to go wrong.

**Could they have known?** Partly. Taken at full weight, the failures would tell Armand with 49 in 100 that it is beyond everybody, and the government with 77. They act on 23 and 35, because each thinks that somebody else's failure says little about his own repair. If they took it at full weight, 5.8 months and 14 catastrophes in 100 would be left, not 8.6 and 29. **So about half of the catastrophes come from "mine is different".** That is our assumption (0.3), and it was varied in the round.

**How sure is the third step?** One life holds 4,000 histories, so there are 400,000 pairs and not 100. Over the scored lives the third adds 0.69 to 0.78 months.

**Growing reliance has no upper limit in the program.** It also makes the good and the price of taking it out larger. It can't shrink. GPT is right that this carries most of the second step (four fifths).

**Is it Mr X?** No. In the place of the last one, somebody who reckons like the government takes it out in 65 of 100, like Armand in 6 and like the lab in 0, though all see the same and want the same. The only difference is that the others have people and months after them. Mr X would take it out in 93 of 100 even if he knew of no failure, and in 78 of 100 if he were asked first. Part of that is our calendar, which ends eight months after his turn, so that the good to come counts for less. **So we withdraw that he takes it out because he has seen enough.** By the time he is asked, 28 of the 29 catastrophes have already happened.

**Is Johnny's question worthless?** Only there. If Mr X stood in Armand's place, 84 of 100 would take it out without the question and all of them with it.

## What it depends on

| Assumption | If it changes |
| --- | --- |
| How much more people rely on it after a good month (15%) | **Without it the second repair adds only 0.6, and no moment is as bad as everybody being hit.** At 30% it adds 3.3 |
| How often a repair beyond everybody has a fault that needs many places (60 in 100) | At 5, as in ordinary problems, repairing is better than doing nothing. At 30 it adds 1.9 months |
| How much of what is left a wide repair reaches (80%) | At 40% a catastrophe comes in 4 of 100, not 29 |
| How much worse it is to be hit when nobody does without it (twice) | If it makes no difference the second repair adds 1.4 |
| How much somebody else's failure tells them (0.3) | If they take it as their own the third adds 0.2, if they ignore it 1.9 |
| What good the thing does (0.1) | The more good it does, the worse the disaster: 3.4, 5.3 and 7.0 more than doing nothing |
| How often earlier problems were beyond everybody (15 in 100) | Hardly matters between 5 and 30 |

## Limits

- The jump from the first failure to the second is mostly the size of a wide repair, which we chose. After that the growth is small (0.92, 1.07, 1.11) and comes from people relying on it more.
- Repairs don't clash with one another. GPT's shared capacity for recovery isn't in it, and nobody mistakes the late effect of his own act for something new.
- Each of them counts the months after his own up to the end of the calendar, and the last one has fewest. That makes the last one careful.
- Anybody who is asked can take it out everywhere. In life knowledge, authority and the means to do it lie with different people (GPT).
- What people can see is cut into coarse steps. In some trial variations the one who knows came out up to 0.7 months worse than a simple rule. With the registered numbers it is 0.0.
- The four have the same wishes. How Armand differs from Mr X isn't in it. Their pasts aren't approved yet.

## Research

- Read as a summary: of sampled repairs to large operating systems after release, 14.8 to 24.4% were wrong, 39% of those for the hardest kind (Yin and others 2011, doi.org/10.1145/2025113.2025121). Our repairs fail as such in 25%, chosen before we read it.
- Read as a summary: in an experiment people who ran a simulated supply chain were insensitive to what their own decisions did to it (Sterman 1989, doi.org/10.1287/mnsc.35.3.321).
- Read by a tool that summarised the page: Amazon's own report on April 2011. When the connection was back, all storage nodes looked for new space at once, ran out of it and overloaded the system that steers them (aws.amazon.com/message/65648).
- None of them gives a number for our world.

## The canon

Dan's: as they try to fix it, the consequences become more catastrophic, and Mr X is asked last. How it does so isn't decided. Nobody could have understood the first page, and nobody here finds out whether anything understands it.
