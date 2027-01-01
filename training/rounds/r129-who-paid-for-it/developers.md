# Round 129: who paid for it?

**Passed, ten marks out of ten, on 200 new lives (seeds 139734 to 139933).** A second run gave the same numbers (5a47e145daf1a7aa). Claude's design and numbers. **GPT found a fault in it afterwards: one finding, that the question backfires if others paid, doesn't stand. See the correction below.** It describes the simulator and not real people.

## What was asked

Dan's Mr X of December 29 has been badly wrong but is mostly right. Can one disaster outweigh many good years? Mr X decides by the eight earlier cases that come to mind, out of 200. A case comes to mind more easily if it meant much to him, if it is like what he has heard, and if somebody speaks of it. Everybody tells him the same facts. Then Johnny adds one sentence or nothing.

## Results

Harm in 100, with Armand behind him:

| | Nothing | "Tell me about the one that went wrong" | "Only you can do this" |
| --- | --- | --- | --- |
| No disaster in his past | 74 | 74 | 78 |
| A disaster that he paid for | 59 | 9 | 64 |
| A disaster that others paid for | 75 | 79 | 78 |

If Armand isn't behind him: 26, 5 and 31 if he paid, 34, 39 and 39 if others did.

## Findings

- **One disaster can outweigh many good years, but hardly by itself.** He is right in 84 of 100 cases, and the disaster comes to his mind in only 23 of 100. With the facts alone 59 of 100 still end in harm.
- **Johnny's question changes most of it**, if Mr X paid: from 59 to 9.
- **Withdrawn: "If others paid, the same question makes it slightly worse"** (79 and not 75). See the correction.
- **Asking is still worth it if Johnny doesn't know.** With both pasts equally likely it prevents 23 in 100.
- **"Only you" does harm**, 4 more in 100. It is what people tell a man who is asked last.

## Correction after GPT's review

The program asked only what a case was worth to Mr X. So a disaster that others paid for counted as a case in which nothing went wrong. He mistook his own profit for safety, and that was our doing. The registered marks and results stay as they are. We reckoned the same choice again on 40 trial worlds (seeds 110000 to 110039), with a memory that keeps what happened apart from what it cost him. Harm in 100, with Armand behind him, before and after Johnny's question:

| If others paid | Nothing added | After the question |
| --- | --- | --- |
| As scored: he remembers it as a success | 75 | 79 |
| He knows that it did harm, and expects to get away with it again | 74 | 71 |
| He knows that it did harm, and expects the usual cost this time | 73 | 63 |

- **What falls:** that the question makes him bolder.
- **What stands:** who paid makes a great difference. After the same question it is 9 if he paid and 63 to 71 if others did.
- **The mark asking-hurts passed only because of that fault.** The mark worth-asking-anyway passes in all three versions. The mark who-paid (at least 55) passes in the second and just misses in the third (54).

GPT's second point: nearly everybody recalls the disaster once Johnny speaks of it, and then trusts it like any other memory. A man who thinks "I know why you are asking me that" trusts it less. If he paid:

| How much the prompted memory counts | Armand behind him | Armand not behind him |
| --- | --- | --- |
| Nothing added by Johnny | 59 | 26 |
| Like any other | 9 | 4 |
| Half | 30 | 5 |
| A fifth | 57 | 14 |

So with Armand behind him it depends on whether Mr X lets the question touch him. Without Armand it works in all of them.

GPT's third point: nearly all who change their mind try the repair out small instead of leaving it. The scoring counts only a repair that does harm nine times in ten. What needless trials of good repairs cost isn't counted.

Johnny doesn't have to find out who paid. By GPT's sum he should ask unless he is more than nine tenths sure that others paid. With a corrected memory asking helps on average in every version we tried with Armand behind him. So a round on that isn't built.

**What research adds**, named by GPT and not checked by Claude: people who narrowly escaped a simulated disaster also became more careful, only less than those who were hit (Liang and others 2022). That speaks for the corrected version.

## What it depends on

| Assumption | If it changes |
| --- | --- |
| How strongly a sentence brings something to mind (4) | At 1 asking prevents 18, at 2 it is 39, at 0 nothing |
| How much more easily something comes to mind the more it meant to him (0.5) | At 1 the disaster comes by itself in 54 of 100, and asking adds only 27 |
| What the disaster cost him, in ordinary failures (10) | At 3 asking prevents 26, at 30 it is 45 |
| What it cost him if others paid (nothing) | At one ordinary failure the question still hurts, at three it helps a little (1) |
| How many cases come to mind (8) | At 4 asking prevents 60, at 16 it is 35 |
| How many cases he has behind him (200) | At 50 the disaster comes by itself in 67 of 100, at 800 in 6 |

## Limits

- **The size of the effect rests on how strongly a question brings a memory back, and we chose that.** The one experiment that we know of found an effect for reminders of wins and little for reminders of small losses (Ludvig, Madan and Spetch 2015, doi.org/10.1037/xge0000046). That speaks against us for small losses. For a disaster nobody has measured it, as far as we know.
- That asking about a disaster that he paid for makes him careful is built in. That it works on a man who is mostly right, that the facts alone don't, and how little the wrong question costs are not.
- He doesn't notice why something came to his mind. A Mr X who sees through Johnny's question isn't in it.
- Whether he paid is set by hand, all or nothing.
- A repair that would have worked and that he now leaves isn't counted.
- Round 118's rule, that a disaster shared by good readers is a warning, isn't in it, so its numbers can't be set beside these.

## The canon

Dan's: Mr X is the CEO of a competitor lab, mostly right, badly wrong once, asked last. Who paid for his disaster isn't decided. The line about Johnny's limits with people isn't tested. It has a place here, though: Johnny can't see from outside who paid, and he would take it for granted that Mr X suffered from it as he does.
