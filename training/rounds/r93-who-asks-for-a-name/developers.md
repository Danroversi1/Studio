# Round 93: who asks for a name

**Passed, 8 of 8, and reproduced (c12f0a9bad1e77b1).** Armand, the Newscaster or a family asks Johnny what he did and who else was involved. He tells all of his own part. Does he give the name? Dan's canon is that it depends on who asks. The design is GPT's (`sims/who_asks_for_a_name.py`, 400 new worlds), and asks that this follow from what comes of a name, not from an order of trust that we wrote.

A name is no verdict here. It leads to somebody who may know whether the danger goes on. Who that is stays open, and Jacques isn't in it.

The three want different things: to stop a system or let it run, to publish or not, to protect themselves or not. How much they want them is drawn anew in every world. Johnny can't see that. He sees whether this person has the evidence already, whether anything can still be prevented, whether a source could be checked in confidence and whether a family has the means to protect itself. From 60 earlier questions by each of them he estimates what a name does (ridge regression, with a part for anyone and a part for this person).

## Findings

| Johnny gives the name | Where it can still help | Where it can't |
| --- | --- | --- |
| Armand | 64% | 26% |
| The Newscaster | 67% | 29% |
| A family | 64% | 9% |

- **What a name can do moves him more than who asks.** Overall 65% against 21%.
- **The person counts as well.** Where all three could use the name just as well, 46% of the Johnnys don't give all of them the same answer.
- **What Armand does with people comes back to him.** An Armand who lets people carry the blame hears the name in 52% of the cases where it could help. One who protects them hears it in 79%.
- **He can judge a case he never met.** If he never dealt with Armand while something could still be prevented, he still names 44% there against 19% elsewhere. He carries it over from the others.
- **His silence costs something.** A third of the harm that a name could have prevented goes on because he keeps it to himself.
- **Moving the blame is part of it.** Without that motive he names less often (25% against 30%), and the difference that Armand's behaviour makes grows from 27 to 47 points. The more he has to gain from it himself, the less he cares what happens to the person.

## Asked separately: would an order of trust do as well?

Yes, better. Written down before the run in `separately.md`. The best order for each Johnny, picked afterwards, brings him 0.27 more per hundred questions than judging every case (he gets 1.76). Going by whom he trusts steadies his guesses, and even somebody who knew everything would gain only 0.09 over it. One order for every Johnny does worse: five of the six by 0.16 to 0.53, the sixth (Armand, Newscaster, family) by 0.06 [−0.01, 0.13], which is no clear difference.

So GPT's strict claim fails: we can't say that no order explains him. What we can say is that the order isn't ours. Each Johnny would need his own, from what these people did.

## What it depends on

| Assumption | If it changes |
| --- | --- |
| Harm to others weighs three times one person's name in the open | **At 1 it hardly matters who asks** (0.14, unclear) |
| The danger goes on in 35% | At 20% unclear (0.23) |
| He takes one person to differ from another | If he hardly does, the person stops counting (19%). That is what the setting means |
| Being exposed does the person real harm | **If it does little (0.3), what Armand does with people no longer matters** |
| He can shift blame a little | If he can shift twice as much, unclear (−11) |

## Limits

- In the first version harm weighed as much as one name, and nothing was at stake. We raised it before we set any mark. Both values are in the table.
- He tells all of his own part in every case. That was fixed.
- Harm to the person named doesn't depend on whether they did something wrong. Nobody here knows that.
- One question, one answer. What the three tell each other afterwards is not in here.
- Who gains by it: whoever asks gains 0.020 on average, less harm 0.019, and in 6% of the cases the name comes out. He doesn't learn who suffers for his silence.
- The marks were set after trials on seeds 111500 to 111999.
