# V5 delivered 22 answers and missed four of five disputes

**24 December 2026 · Offline development result · Failed the registered test**

One record says Otis announced a delay to a satellite launch. A second says he made no such announcement. The verifier ranked both correct records first and scored their contradiction at 0.951 in one direction and 0.908 in the other. Even so, the final model gave a dispute probability of 0.465, below the frozen cutoff of 0.517. The observer received “unknown.”

This case shows where the disagreement disappeared. It happened before the observer had a chance to choose whom to believe. The records are synthetic examples. No inference about a character’s motives follows.

## What the comparison earned

The [registration](../benchmarks/receipt-recall-v5.md) required at least 24 answers out of 48, at most 10% error among those answers and both correct references delivered for every dispute. The [new challenge](../benchmarks/receipt-recall-v5.challenge.json) contains two questions per scenario and five actual disputes. Its answers were scored once the settings were frozen.

| Method on the same challenge | Answered | Wrong | Disputes delivered | False disputes | Dispute Brier |
| --- | ---: | ---: | ---: | ---: | ---: |
| Frozen v4 | 0 | — | 0/5 | 0 | — |
| Refit independent sides | 23 | 3 | 1/5 | 0 | 0.04508 |
| Learned dispute intercept only | 23 | 3 | 1/5 | 0 | 0.04576 |
| Two-way NLI without pair alignment | 21 | 3 | 0/5 | 0 | 0.05057 |
| **V5 with pair alignment** | **22** | **3** | **1/5** | **0** | **0.04692** |
| Same v5 posterior with v4 costs | 5 | 1 | 4/5 | 1 | 0.04692 |

The primary method gave 19 complete answers, three errors (13.6% of returns) and 26 abstentions. Two errors incorrectly denied open questions. The third got the state right but cited the wrong receipt. All four missed disputes were withheld. The older costs on the new probabilities flagged four actual disputes and one false dispute, withholding every other question. No row passed.

**The two-way signal did not improve the challenge result.** Lower dispute Brier loss is better. Against the learned-intercept control the change was +0.00116, with a descriptive paired scenario bootstrap interval of +0.00048 to +0.00194. This small controlled study says little about other distributions. The comparison with v4 changes several components at once.

A post-hoc count helps explain why. Both directional contradiction scores exceeded 0.80 in all five actual disputes and in 27 of the 43 other questions. Even with a full alignment weight, 18 of those other questions cleared that descriptive threshold. The model often found tension between statements without establishing that the tension settled the specific claim. The threshold of 0.80 played no role in the decision.

## The same evidence, three different checks

- On the new challenge, both winning citations were right in all five disputes. The primary rule delivered only the case about Pilar and the beach. The other four observers received no account of the disagreement.
- Feeding the true state and correct references into the frozen cost selector returned all 30 answerable cases correctly and abstained on 18 unknowns. This is expected with a zero diagonal and positive off-diagonal costs. It validates the implementation under perfect information. It cannot validate tradeoffs under uncertainty.
- With true states and the retrieved citations, 29 of 30 answers were complete. For Hana, a reverse handoff was cited instead of the direct denial. The direction of a handoff needs its own check. The [saved traces](../benchmarks/receipt-recall-v5.results.json) separate perception from any subsequent policy choice. No source trust was supplied, so the policy deferred every time.

## Reachability and model selection

| Probability | V4 fitted ceiling | V4 observed challenge max | V5 feature-box ceiling | V5 observed challenge max |
| --- | ---: | ---: | ---: | ---: |
| Support, including disputes | 0.999702 | 0.791691 | 0.99999967 | 0.881585 |
| Denial, including disputes | 0.966609 | 0.473012 | 0.99999925 | 0.775086 |
| Dispute | — | — | 0.99999892 | 0.539993 |

V4’s clipped linear predictors could exceed 5/6 on both sides. The observed scores did not. V5 ceilings maximize over a box of allowed feature values, which real sentences may never realize. V5 acts on individual state probabilities. The two marginal side probabilities above include the dispute mass.

For v4 let the marginal probabilities be *e* and *c* and let *J* be the joint dispute mass. Subtract the cost of withholding from the other expected costs. The gaps for support, denial and dispute are respectively **5 − 6e + 9J**, **5 − 6c + 9J** and **4 − 3(e + c)**. At zero opposing probability, 5/6 comes from cost five for asserting a claim with no evidence versus one for withholding a supported claim. The dispute gap is independent of *J*. Even at the most favorable feasible *J*, all three gaps were positive on every archived v4 calibration and challenge question. Changing dependence alone could not have retrieved one answer at those fixed marginals.

V5 uses an interaction fitted directly in the four-state likelihood, unpenalized intercepts and log odds without division by four. Scenario-level cross-validation chose a slope penalty of 1. The fitted two-way cue coefficient was −0.053. With only five calibration disputes it should not be interpreted as a general effect. The primary cutoff was 0.516851687. Its conditional 95% bootstrap interval was 0.456 to 0.553 with predictions fixed. Out-of-fold calibration yielded 24 answers with eight errors, one correct dispute and one false dispute. The challenge received the same cutoff without any quota adjustment. All visibility checks passed.

## Next test

Test whether an observer should see two sourced accounts even when the engine withholds a verdict. Include hard negatives about a different event, a reversed exchange and a nearby location. Score false alerts alongside both-citation recall. Keep all independent cases sealed. No live upgrade or named character behaviour is warranted.

## Local review

- Registration commit `c492f5b` and [input pin](../benchmarks/receipt-recall-v5.pin.json)
- Calibration commit `4435b8e` and [frozen parameters, out-of-fold scores and archived oracles](../benchmarks/receipt-recall-v5.thresholds.json)
- [Replay commands](../benchmarks/receipt-recall-v5.md#offline-reproduction) and [review generator](../scripts/review-receipt-v5.py)

The local calibration file has this SHA-256 digest.

```text
b0bdcfbfc5638508a50641c4ad775c215fd633d091c39666181df52cbf19c67d
```

Build the interactive review locally without loading model weights.

```sh
python scripts/review-receipt-v5.py > receipt-recall-v5.html
```
