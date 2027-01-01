# Round 84: sense of control, once more

Written before the run. Outside canon.

Round 82 asked whether Armand learns when a check is worth ordering, from weekly reports on how well checks work. It
failed 12 of its 19 marks, and the search had never found a use for the reports. Round 82 stays failed, with its
registration, results and explanation as they are. This is the one repeat its write-up allowed, and only because
round 83 passed first.

**What is the same:** the world, the reports, the account, the mandate, his 39 weights, the four starts, the three
objectives, and all 19 marks, word for word. The judging code is round 82's own (`sims/sense_of_control.py`, unchanged).
The full design is in `../r82-sense-of-control/registration.md`.

**What is new:** the way he learns (`sims/action_values.py`, tested in round 83), and the worlds. The 600 practice worlds
are no longer split into practice and selection. This learner fits its values and its one price on all of them.

**What was already known.** On used worlds the new learner earned about 2 per 1,000 more with the reports than without,
at the same safety, in four of four starts, and about 2.4 more than with his reports in another order. It had about half
a wrong use per 1,000 more with the reports than without. So mark 2 (fewer wrong uses than without reports) will
probably fail. A learner told to earn as much as a mandate allows uses the safety it is allowed. The mark stays, because
changing it now would be choosing it after seeing the answer.

**How it will be read, written down now:**

1. The round passes only if all 19 marks pass.
2. If only mark 2 fails, the round has failed, and the write-up says as a separate finding that he did learn to use the
   reports, and spent the gain on money and not on safety.
3. If any mark on timing fails (4, 5, 12 to 19), sense of control is out. No third try.

Seeds: 112400 to 112999 practice, 113000 to 114599 scored, 114600 and 114601 rehearsal.
