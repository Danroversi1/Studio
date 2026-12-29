# Round 128: who could have stopped it?

**Passed, ten marks out of ten, on 200 new lives (seeds 139532 to 139731).** A second run gave the same numbers (0dc09fd185c0684b). Claude's design and numbers, joining rounds 126 and 127, which were GPT's ideas. Reviewed by GPT afterwards, see the audit below. It describes the simulator and not real people.

## What was asked

A page has failed, and Ilya had approved it. Mr X is about to use a repair, and a source that nobody understands warns of it. Johnny tells Ilya that it was his page, or spares him. Ilya passes the warning on or keeps quiet. Armand hears what Ilya says and races or steps back. Mr X hears it too and acts. What is each step worth, and what happens if they choose for themselves? Only harm done by Mr X is counted.

## Results

Every step set by hand, harm in 100:

| | Armand races | Armand steps back |
| --- | --- | --- |
| Ilya keeps quiet, Mr X doesn't know who approved the page | 54 | 33 |
| Ilya keeps quiet, Mr X knows | 43 | 22 |
| Ilya speaks, Mr X doesn't know | 23 | 9 |
| Ilya speaks, Mr X knows | 13 | 5 |

| Who | Alone | Last of the three | On average over all orders |
| --- | --- | --- | --- |
| Ilya speaks | 30 | 16 | 24 |
| Armand steps back | 21 | 8 | 16 |
| Mr X learns who approved it | 11 | 4 | 8 |

If they choose for themselves, and Mr X doesn't know who approved the page:

| | Harm in 100 | Ilya speaks | Armands who step back |
| --- | --- | --- | --- |
| A wrong warning costs Ilya the usual price | 18 | always | 37 in 100 |
| Three times that, and Johnny spares him the truth | 41 | in 16 of 100 | 26 |
| Three times that, and Johnny tells him | 11 | always | 40 |

## Findings

- **Nobody has to understand the page to stop the second accident.** Three ordinary steps bring it from 54 down to 5.
- **Ilya counts most, whatever the others do.** Then Armand, then the truth about the first page.
- **The steps replace each other in part.** Together they prevent 48, alone they add up to 62. Whoever acts last seems to matter least.
- **Left to themselves they still leave 18.** Ilya speaks, but only one Armand in three steps back.
- **One sentence from Johnny can be worth 30.** If Ilya's name is dear to him, he keeps quiet as long as he trusts his eyes. Once he knows that it was his page, he speaks. That also moves Armand, who hears it too.
- **That sentence works in a narrow place only.** Ilya's name has to be dear to him, but not too dear, and some things have to be beyond everybody, but not most. Outside of it he speaks or keeps quiet in any case, and Johnny changes nothing.

## What it depends on

| Assumption | If it changes |
| --- | --- |
| A wrong warning costs Ilya three times the usual price | At once or twice he always speaks. At four times Johnny's sentence is worth 21, at six nothing |
| Three kinds of thing in ten are beyond everybody | At none, one or six in ten the sentence is worth nothing |
| The same, for what Ilya and Armand are worth alone | Ilya 25 to 34, Armand 18 to 22 |
| Harm done by Mr X weighs half as much with Armand as his own | At nothing, the warning makes slightly fewer Armands step back (6), not more |

## Audit after GPT's review

GPT's points, each checked by Claude on 40 trial worlds (seeds 110100 to 110139). It comes after the result, so it is no verdict.

- **Is the warning counted twice?** No. Round 127's factor of 2.29 isn't used here. Mr X and Armand each weigh what Ilya says once.
- **Each man judges the other by his own chances.** Right, and that was a shortcut. If each goes by what the other's repairs do on average, 18 stays 18, 41 becomes 42 and 11 stays 11. Two to six fewer Armands in 100 step back. No finding changes.
- **One person alone.** Of the second accidents that happen when everybody chooses freely, how many would this one change have prevented, while the others answer it in their own way?

| Changed | Usual price of a wrong warning | Three times that, and Johnny spares Ilya |
| --- | --- | --- |
| Johnny tells Ilya | 0 in 100 | 73 |
| Ilya speaks | 0, he does already | 73 |
| Armand steps back | 50 | 37 |
| Mr X learns who approved the first page | 46 | 29 |
| Any one of the last three | 61 | 75 |

- **This says who could have prevented it, not who is to blame.** The averages in the table above say neither.
- **Armand's own harm**, roughly: one who races does harm in 14 to 19 of 100. It isn't in any of the numbers above.
- **The warning selects the hard cases.** By GPT's reckoning, three in ten things are beyond everybody at first, and about eight in ten once a page has failed that Ilya had approved and somebody warns of the repair. That fits the film's moment. But Johnny can't know it if he decides before there is a warning.

**Johnny's own choice isn't built.** GPT asked for a sum by hand first. If a harm weighs 5 with him, telling is worth 1.5 in the narrow place where it works. Before there is a warning it is worth 0.45, because a warning follows in only 30 of 100 cases. If he doesn't know whether he is in that place (two of the five prices we tried, one of the four shares of things beyond everybody, all taken as equally likely), about 0.04 is left. Knowing Ilya perfectly would then gain at most about 0.02, and GPT's own mark was 0.06. So Johnny can't reckon his way to telling his friend. Round 117 said the same.

**Marie's own step isn't built either.** GPT proposed that she, a physicist, could give up a scarce experiment of her own to try the repair out small. That is a new circumstance and Dan's to decide. By hand we asked whether it matters that it is Marie: she may see whether Johnny's fear comes from the repair or from his shame, which a stranger can't. If she reads him rightly three times in four, she stops 53 of 100 harmful repairs, a stranger 51. At nine in ten it is 57. It is worth 0.01 to 0.04 to her, about our least mark of 0.03. What decides is how much the experiment costs her: at half the price she stops 87, at twice the price 17. So knowing him changes little here, and what she gives up changes a lot. All of these numbers are assumed.

## Limits

- Ilya learned his choice in the world of round 126, where Armand's hurry is fixed. He doesn't know that his warning also reaches Armand.
- Armand's own accidents aren't counted.
- Marie, the government and Jacques aren't in the chain. Neither is the first page's way to Mr X.
- Why Johnny would tell Ilya or spare him isn't in it. His sentence is set by hand.
- All limits of rounds 126 and 127 hold here too.

## Tried by hand and not built

GPT proposed that two rivals may take the same mistake for two independent confirmations. By hand, somebody who learned from colleagues what another man's confidence means goes ahead at once in 62 of 100 cases, one who learned it from rivals in 60. So the rivalry adds almost nothing. A man who simply multiplies the two pieces of evidence goes ahead in 68, which does 2 more in 100 harm. What matters more is no mistake at all: seeing the rival go ahead makes Mr X bolder (60, not 49), and as far as he can know he is right.

## The canon

It changes nothing in the canon. Whether Johnny tells Ilya, and when, is for Dan to decide. The line about Johnny's limits with people isn't tested.
