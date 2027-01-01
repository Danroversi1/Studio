# Round 97: who takes it

**Passed, 7 of 7, and reproduced (983bb579317f82e8).** Two people learn of the same problem, and one is enough. Each would rather that the other did it. Does either of them deal with it (`sims/who_takes_it.py`, 600 new pairs)? The question is GPT's. The steps of knowledge follow Thomas, De Freitas, DeScioli & Pinker 2016, found on PubMed ([doi 10.1037/xge0000153](https://doi.org/10.1037/xge0000153)).

Nobody here thinks about what the other thinks. In 6,000 ordinary matters the two count how often the other steps in. Both learn at once. Then each deals with it if the effort is less than what it is worth to them, times the chance that the other doesn't.

## Findings

| What he knows | He deals with it |
| --- | --- |
| The other doesn't know | 66% |
| He can't tell whether the other knows | 48% |
| The other knows, and is unsure about him | 38% |
| The other knows that he knows | 42% |
| They were told together | 41% |

- **Knowing that the other knows makes him step back** (−11 points), and one step of knowledge further he comes back a little (+4). If neither can tell these moments apart, the difference is gone.
- **Two hardly do better than one.** It stays undone in 31% if both were told together, and in 34% if he knows himself alone.
- **If it matters a lot to both, two do worse than one,** by 8.7 points.
- **The worst case is a mistake:** he is sure that the other was told as well, and the other never heard of it. Then it stays undone in 59%.
- **"I'll take it" spares double work and no more.** Both do it in 5% and not 13%, but it stays undone about as often (0.5 points better). If somebody says so and doesn't, it stays undone in 78%.

## Against the published experiment

Their abstract reports a zigzag with the depth of knowledge. Ours goes up and down in the same places. We compared no sizes, and we have read only the abstract. They explain it by people thinking about each other's thoughts. Here counting is enough, so the pattern by itself can't tell the two explanations apart.

## Written down before the run

All held: a word helps less than 3 points, two do worse than one if much is at stake, and the second step is learned late.

## What it depends on

| Assumption | If it changes |
| --- | --- |
| They shared 6,000 ordinary matters | **At 1,500 the second step is reversed** (−2 points). Also if they forget slowly |
| The other knows in half of the unsure cases | At 80% the first step shrinks to 4 points |
| It is worth at least 0.3 to each | If it may be worth only 0.1, a second person helps more (9 points) |
| They keep their word at least 60% of the time | Down to 20%, a broken word still leaves 71% undone |

## Limits

- That somebody who expects the other to act does less is how they are built. That it follows what each knows is learned.
- Both see afterwards whether the other did it. In life one often doesn't.
- One moment, one decision. Nobody comes back a week later to look. Round 95 does that for one person.
- Whoever speaks first can't gain by speaking, so nobody uses the word as a means.
- Two people stand for any two. Nothing here is about Johnny or Armand in particular.
- One fault was mended after the first trial (see `separately.md`). The marks were set after trials on seeds 113000 to 113599.
