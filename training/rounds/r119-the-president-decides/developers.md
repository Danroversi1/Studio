# Round 119: the president decides

**Passed, 10 of 10, and reproduced (2bdb4b1dd5b9f34d).** Round 118 only let the page be passed on. Here the president chooses before Mr X gets it, on the word of an intelligence agent who can be wrong about how near Mr X is by himself (`sims/the_president_decides.py`, 600 new lives). The four choices are GPT's proposal; the numbers and the code are Claude's, and GPT hasn't seen the code.

The president has to foretell Mr X, and takes him for a man like Armand, who sees the danger. A second president, who knows what Mr X really expects, shows what that mistake costs.

## Findings

| The president's choice | A second accident | If Mr X was hardly near it himself | If he is hardly ever caught | If Mr X has often been beaten |
| --- | --- | --- | --- | --- |
| Keeps it | 48% | 17% | 48% | 48% |
| Warns him, without the page | 47% | 27% | 47% | 13% |
| One trial under watch | 21% | 6% | 66% | 6% |
| Hands it all over | 76% | 76% | 76% | 20% |

- **Keeping it isn't safe.** Mr X finds it by himself in half of the lives, and then nobody has told him that it did harm. Round 118's 4.5% assumed that he never would.
- **A bare warning cuts both ways.** It tells him of the harm, and that there is something to find. For a man who is far from it, it makes things 10 points worse. For a man who has been beaten often it takes off 34.
- **The trial is best, and most of what is left is a Mr X who says no.** He declines in 20%.
- **The president is wrong about Mr X and it hardly matters, until the watch is bad.** The president expects a second accident in 20% after handing it over; it comes in 76%. With a good watch that costs 0.5 points, since the trial is right either way. If Mr X is hardly ever caught it costs 23: this president still chooses the trial in 90%, and Mr X uses it in secret in 72%.
- **Nobody hands it over, but we built that in** (see below). With the trial off the table this president warns in 98%.
- **How good the agent is doesn't matter here,** because the trial wins whatever the agent says.

## Corrected after GPT's review (December 29, UTC)

- **Handing it over could never win.** In our sums a bare warning tells Mr X all that the page would tell him, so it is at least as safe whenever hearing about it makes him go on more than Armand would alone. The difference is 0.8 times (1 - p) times that gap. So the tenth mark is no finding. To make it one, the page has to do something that a warning can't, such as prove that both speak of the same discovery.
- **This president makes two mistakes, not one:** how much danger Mr X sees, and that he would learn from a warning at all. They aren't separated.
- **The blame is a second motive.** An accident counts half as much again if a warning was held back. Without it this president would keep the secret, not warn, if the trial is off the table (all of 200 trial lives). The first choice is the trial either way.
- **The watch only deters.** Catching him early, stopping him and finding out later are different things and are one number here.
- **"Uses it in secret" and "goes on although it failed" are what he would do,** also in lives in which he declines the trial.
- **The president learned how good the agent is from the true odds,** which nobody would ever see. That the agent doesn't matter rests on the trial winning anyway, not on this.
- **What stands:** being wrong about Mr X costs little under a good watch and much under a bad one.

## What it depends on

| Assumption | If it changes |
| --- | --- |
| He is caught in half of the cases | At one in ten the trial is 18 points worse than keeping it |
| Being caught costs him 10 | At 3 the trial is 6 points worse than keeping it |
| The finding is worth 3 | At 8 the trial is 18 points worse than keeping it, and being wrong about him costs 20. At 1 handing it over is better than keeping it |
| Harm costs whoever did it 5 | At 20 handing it over is 30 points better than keeping it |
| Knowing that it exists brings him a fifth closer | At nothing a warning never hurts. At three fifths it adds 34 points for a man who was far from it |
| A small trial costs 0.6 | At 1.5 the trial spares 14 points, not 27, and being wrong about him costs 8 |

## Limits

- The president wants no second accident and nothing else: no votes, no advantage for the country, no science, no secrets. That is why the president never hands it over. Weighing those against each other is a round of its own.
- While the trial lasts both sides hold still. That takes the race away and is most of why it works.
- The president knows what the prize and the harm are worth to Mr X, and mistakes only what he expects.
- "Like Armand" is one kind of mistake, picked by us. A president who feared Mr X more than is right isn't tested.
- That a trial shows a failure in 95%, that mending fails in 90%, how near Mr X is, the watch and the hint are all assumed.
- In a first version Mr X compared the trial with being alone, without Armand, and declined in 75%. That was wrong and was changed before the marks were set. It also makes the trial look better.

## The canon

The line about Johnny's limits with people isn't tested. The president makes a mistake of the same kind: taking Mr X for the man already known. We built that in; what it costs is the finding.
