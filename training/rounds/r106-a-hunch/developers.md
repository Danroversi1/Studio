# Round 106: a hunch

**Passed, 5 of 5.**

| | Neither | Speak | Look first | Both |
| --- | --- | --- | --- | --- |
| Wrong things said, per 100 hunches | 15.6 | 18.2 | 14.7 | 17.0 |
| Right ones lost, of 100 | 19.9 | 18.0 | 16.4 | 15.0 |
| Looked first | 46% | 40% | 55% | 50% |
| Worth of 100 hunches | 17.7 | 17.7 | 18.4 | 18.4 |

- **The memory that says speak costs as much as it brings.** The one that says look first is the useful one.
- **With both he loses the fewest right hunches, and still says more wrong things than with neither.** The second steadies the first, but does not undo it.
- Hunches are right 35, 55 or 75 times in 100. Being right but early is not modelled separately from being wrong.

**Built in.** That a memory acts in moments like it, that a changed lesson acts at once, and which act each lesson leans to. One reader coded the leanings and nobody has checked them blind.

**Limits.** Every number is assumed, above all the most a memory can add (0.15) and how often a fitting moment brings it back (1 in 2). `sims/formative.py`, seeds 121000 to 121199. Pass marks were set after two throwaway trials (127000 to 127399), so a pass says the effect repeats on new stories, not that it was in doubt. Outside canon.
