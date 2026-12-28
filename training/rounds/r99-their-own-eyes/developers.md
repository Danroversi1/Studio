# Round 99: their own eyes

**Passed, 8 of 8, and reproduced (0ace2980bcb31e54).** The same sign means something else to each of them. Does Johnny notice (`sims/their_own_eyes.py`, 600 new pairs)? The question is GPT's: in round 98 he took it that a sign tells others what it tells him, so his "perspective" may only have been projection.

Each has met every sign 100 times in their own life. He was there for 10 of theirs and saw how it turned out. He has also seen what this person does after 8 other signs, 80% of which mean the same to both. Then comes a sign after which he has never seen them act.

- **Counting:** what this person does in general.
- **Pooled:** how often the sign was right, whoever it was that saw it. The same evidence, without asking whose it was. GPT asked for this rival.
- **Projection:** how often it was right for him.
- **Their eyes:** how often it was right for them, leaning a little on his own past.
- **Learns:** picks whichever of these best foretells what they did after the other signs.

## Findings

Points off, and in brackets how often it stays undone.

| What the sign told him, and them | Counting | Pooled | Projection | Learns |
| --- | --- | --- | --- | --- |
| Neither: he doesn't know | 19 (23%) | 8 (26%) | 9 (25%) | 6 (27%) |
| Him no, them yes | 20 (48%) | 31 (53%) | 32 (54%) | 11 (42%) |
| Him yes, them no | 19 (23%) | 30 (20%) | 31 (20%) | 10 (25%) |
| Him no, them yes, and he never saw that | 20 (48%) | 33 (55%) | 32 (54%) | **39 (57%)** |

- **He can escape his own reading,** if he has seen how signs turned out for the other person. 90% come to go by the other's past, and nobody told them to.
- **It matters whose past it was.** The same evidence pooled is as wrong as projection.
- **It gets more done in one direction only.** If they think that he has it, it stays undone in 42% and not 54%. If they feel alone, he leaves it to them, and slightly more stays undone (25%, not 20%).
- **Where the sign means the opposite to them and he never saw that, he is worse than one who only counts,** by 19 points. He trusts his reading and has only his own past to read from. It stays undone in 57%, not 48%. This holds for that case alone, see the correction below.
- **Where every sign means the same to both,** 41% go by themselves alone.

## Correction, December 28

The hidden signs in this round were all ones on which the two differ. GPT asked for the others. Worked out afterwards on the trial pairs, so this is no scored result:

| He never saw their past with the sign | Counting is off by | Learns is off by |
| --- | --- | --- |
| It means the same to both | 19 | 5 |
| It means the opposite | 19 | 38 |
| As often as in his life (80% the same) | 19 | 11 |

**So trusting his reading pays on average, also where something is hidden.** It fails badly in the rare case. An earlier version of this page, and the brief, made it sound as if hidden things made him worse in general.

## Written down before the run

All held. Where they read a sign alike, looking through their eyes costs nothing (4 points better).

## What it depends on

| Assumption | If it changes |
| --- | --- |
| 80% of the other signs mean the same to both | The first mark fails on both sides: at 50% projection was no use to begin with, at 100% he has no reason to doubt himself |
| He has seen them after 8 other signs | At 4 only 60% look through their eyes, and the first mark fails |
| Signs are right 90% of the time | At 75% the first and the seventh mark fail |
| He saw 10 of their times | 3 are enough for the marks |

## Limits

- The ways that he can pick from are ours. That people have their own past with a sign is one of the ideas on offer. He learns whether it fits.
- **He never doubts a blank.** He could notice that he saw nothing of their past with this sign, and ask. He can't here, and that is the reason for the worst case.
- He needs about 240 occasions with this person and 80 of theirs that he witnessed, far fewer than in round 98, but signs come ready sorted here.
- GPT's network that learns the structure from raw events is not built. Neither are signs that only one of them can see, or experience of people in general.
- One moment, one decision. Two people stand for any two. No size was compared with a published one.
- The marks were set after trials on seeds 114200 to 114799. One assumption was changed before that (see `separately.md`).

## An audit of round 98

GPT asked why the other person's rate came out as 64% before and 66% after. Unrounded it is 64.8% both times. The gap came from our rounding.
