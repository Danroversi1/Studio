# Round 30: failed, 5 of 6 gates passed

> Round 31 repeated this on fresh years. Johnny's gain from unearned chances and the cost of honesty to him did not repeat. That Marie pays, and that she gains when his asking means something, did.

Only Johnny knows whether he has changed. He asks for three more chances, and Marie decides from how that has gone on average.

| Per 100 offers | Johnny | Marie | The pair |
| --- | ---: | ---: | ---: |
| He has not changed, and gets the chances | +0.37 | −0.90 | −0.54 |
| He has changed, and gets the chances | +2.55 | +1.51 | +4.07 |
| Counts only himself: always asks | +1.02 | −0.18 | +0.84 |
| Counts her gain as his own: asks only if he has changed | +0.77 | +0.45 | +1.22 |

- **The uneven risk is confirmed on new draws.** Unearned chances help Johnny, +0.37 [0.04, 0.76], and cost Marie, −0.90 [−1.41, −0.40]. His gain is an average: he comes out ahead or level in only 147 of 300 histories.
- **When he counts her gain as his own, his asking becomes a true signal.** Marie gains +0.63 [0.28, 0.98] over the careless Johnny.
- **The failed gate was our prediction that honesty would also pay him.** It cost him 0.26 [0.03, 0.53]. We expected Marie to stop believing a Johnny who always asks. She did not.

**Why she kept believing him.** We set the chance that he has changed at 30%. In the training histories her break-even was 29.5%, so she trusted him by a hair. On the scored histories it was 37%, and trusting him lost her value. With a chance below 29.5% she would refuse the careless Johnny, he would get nothing, and honesty would pay him too. So this gate turned on one authored number. That is a weakness of the design, and the reversal is arithmetic, not a new result.

**Limits.** The two "asks" gates each rest on one learned decision, not on 300 independent ones. Johnny's care has two authored values and is not itself learned. The 300 histories are those of rounds 27 to 29, with new draws.

**Next.** Let Marie learn from her own evenings whether his word is good, instead of starting from an average. Then the cost of a false promise can reach him.
