# Round 102: a past, or only a personality

**Failed, 3 of 5. This is the stop rule, and it has triggered.** Memory does not predict his choices better than a good habit model does.

| Compared with memory | Difference | Mark |
| --- | --- | --- |
| How often he does each act | 33.9 worse (100 nats) | 10 |
| A habit for each kind of moment | 0.8 worse | 1, missed |
| The same habit, for 10 moments after a lesson turns, learning only from what he does | 2.2 worse | 1 |
| A habit kept by how a situation looks, told the same thing: error in new situations with the same meaning | 8.6 points | 1 |
| A habit kept by meaning, told the same thing | 0.4 points | 1, missed |

- **What helps is organising him by meaning and letting one conversation change him.** A habit can do both.
- **Consequence, as agreed with GPT beforehand:** keep the memory records for continuity, for where a trait comes from, and for directing. Drop the claim that they predict him better.
- With a cap of 0.3 the last mark would be met, because a memory that comes back now and then is then unlike a weak habit that is always there. That is a reason not to raise the cap: it would buy the claim with an assumption.

**Narrower than GPT's design.** No independent readers judged how Johnny would change, so the memory model is right by construction and only its rivals' errors carry information. This tests mechanics, not fidelity to a person. Persistence to day 30 was not tested.

**Built in.** That a memory acts in moments like it, that a changed lesson acts at once, and which act each lesson leans to. One reader coded the leanings and nobody has checked them blind.

**Limits.** Every number is assumed, above all the most a memory can add (0.15) and how often a fitting moment brings it back (1 in 2). `sims/formative.py`, seeds 120200 to 120399. Pass marks were set after two throwaway trials (127000 to 127399), so a pass says the effect repeats on new stories, not that it was in doubt. Outside canon.
