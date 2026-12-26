# Round 60: passed, 7 of 7 gates. He learns to sound her out, and it is worth a little

**Not canon.** The director's canon (Dec 24, 2026) is a couple who love each other and want a family, where conflict is pressure on a strong bond. A Marie who leaves for good is a what-if that tests how far "tell her" holds. It must not go into the live engine or be read as her character unless the director says so.

Round 59's question with a learner that doesn't get stuck, on new stories. One Marie in four would leave on hearing it, and Johnny can't know which one he is with. On an evening he can sound her out, and her answer is right three times in four.

**What changed in the learner.** Every practice story is lived with both Maries and weighed by how many of each there are, so luck in whom he meets no longer decides which policy looks good. The search starts four times (`trainloop/restarts.py`) and the best on the check stories is kept. All four starts now leave "never tell her" and end within half a point of each other. In scoring, too, every story is lived with both.

| Claim | Result, 95% interval | |
| --- | ---: | --- |
| He sounds her out about once or more before he tells her | 4.8 times [4.5, 5.1] | pass |
| At least 2% better for him than telling on sight | +5.0 [3.9, 6.0] | pass |
| At least 0.5% better than never telling her | +2.0 [0.9, 3.0] | pass |
| She leaves in at least 12 fewer of 100 than if he tells on sight | −18.3 [−19.2, −17.3] | pass |
| He tells her in at least 50 of the 75 stories in which she'd stay | 68.8 [67.1, 70.4] | pass |
| At most 0.5% worse than "ask once, tell her if she is warm" | +0.1 [−0.1, 0.3] | pass |
| Knowing from the start would spare him at least 6% more | +11.2 [10.3, 12.2] | pass |

| | He carries, % of the blow | Told | On day | She leaves |
| --- | ---: | ---: | ---: | ---: |
| Tells on sight | 38.2 | 100 | 1 | 25 |
| Never tells her | 35.3 | 0 | | 0 |
| Asks once, tells if warm | 33.4 | 61 | 26 | 7 |
| Learned | 33.3 | 76 | 21 | 7 |
| Knows from the start | 22.1 | 75 | 16 | 0 |

(The day counts a story in which he never tells her as 61.)

**What he learns.** Ask, evening after evening, until her answers are warm on balance. Then tell her at once. If they stay cold, keep it. That is another policy than "ask once" and tells 14 more Maries in 100, but it is worth the same to him: the later he tells her, the less there is left to gain.

**Sounding out is mostly not worth much.** It closes about a sixth of the gap between never telling her and knowing. Its answers come late and are wrong too often.

## Where each conclusion flips

The policy was learned with our numbers and then tried in other worlds. It doesn't adapt.

| Finding | Assumed number (ours) | Where it changes |
| --- | --- | --- |
| Better than telling on sight | One in four leaves; losing her weighs one crash | Telling on sight wins at 1 in 10, and if losing her weighs half |
| Better than never telling her | The same, and how good her answers are | Never telling her wins at 1 in 2, if losing her weighs 2, if her answer is right 6 in 10, or if being asked hurts her as much as a broken word |

So the sounding out only pays in a middle: enough doubt to need it, answers good enough to use.

**Limits.**
- Marie answers a general question and doesn't guess what it is about. A real one would.
- Her answers don't depend on how things are between them.
- The gap to knowing isn't all reachable. No learner without that knowledge could close it.
