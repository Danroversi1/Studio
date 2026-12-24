# Do two receipts disagree about this claim?

**24 December 2026 · Local v5 registration before inference**

V4 [withheld the entire challenge](../docs/receipt-recall-v4.md). Test whether comparing opposing statements in both directions improves a direct prediction of dispute while a separate coverage rule keeps the observer informed. This is a synthetic development test. No Studio actions, hosted inference, source-trust assignments, character changes or private inputs. The [independent commitment](receipt-recall-v2.addendum.md) stays sealed.

## Data and evidence boundary

Two assistants using the same model wrote fresh public [calibration](receipt-recall-v5.calibration.json) and [challenge](receipt-recall-v5.challenge.json) scenarios separately. The labels and wording were inspected before scoring. Each collection has 24 scenarios, two questions each, five receipts per scenario and 48 questions in total. There are 18 unknown, 15 supported, 10 denied and five disputed claims. That rate is assumed. Each collection has cases where other memories contradict one another about a different event. N means neutral on the particular claim. E and C identify its supporting and opposing receipts. No more than one correct receipt per side is allowed in these fixtures.

Keep both questions of a scenario together. Shuffle memories and questions with fixed split-specific seeds. Reuse the v3 Story Time checks, pinned parser and CPU inference model and the v4 event comparison rules. An unexpected receipt, text, clock or source invalidates the run. Exact duplicates from earlier public sets are rejected. No key, destination state, trust, cost or role enters the inference model.

## Registered procedure

1. Use the **frozen v4 temperature of 2.65** from the older, disjoint calibration set. Score all five eligible memories against the claim. Keep the strongest support and denial separately. The v4 contextual dilution of denial remains in place.
2. Select two distinct receipts maximizing the product of the adjusted support score for one and the adjusted denial score for the other, with deterministic ID ties. This product selects candidates only. Where single-side winners differ, they already maximize it. Never compare a receipt with itself. If no nonzero candidate exists for one side, no dispute can be delivered.
3. Feed A then B and B then A to the local NLI model. Take the smaller of the two contradiction scores. Multiply by the lesser v4 compatibility weight for each receipt against the question. Opposed explicit weekdays, day parts or seasons across the pair set this weight to zero. The cue is fallible. It is never an extra record of what happened.
4. Fit a four-state multinomial model. The logits for unknown, supported, denied and disputed are respectively **0, s, d, s + d + i**. Each side term is a fitted intercept plus a slope on its best adjusted log odds. The interaction has a separate intercept and slope on the contextual two-way contradiction cue. Clip log odds to ±12 with no division by four. Fit by joint log loss, leaving all intercepts unpenalized. The disputed probability is the normalized fourth score. No independence product is imposed in the primary arm.
5. Compare four fits on the same candidates. **Product** fixes the interaction to zero. **Prior only** fits its intercept alone. **Raw pair** uses the two-way cue without the extra alignment weight. **Paired** is the prespecified primary arm. Report the paired-minus-prior-only change in dispute Brier loss and a descriptive 2,000-draw paired scenario bootstrap interval with predictions fixed. Report observed marginal maxima and box ceilings on each side and dispute. Extrema over the independent clipped-feature box occur at corners by coordinate-wise monotonicity of the odds for fixed other logits. These bounds may exceed what text can realize.
6. Use six scenario folds (zero-based scenario index modulo six). Tune slope penalty on summed training loss with half the penalty times the squared slope norm. Candidates are 0.001, 0.01, 0.1, 1, 10 and 100. Minimize validation log loss across the remaining five inner folds for each outer fold. Prefer the larger penalty on exact ties. Produce one out-of-fold posterior per calibration question. Reselect the penalty over all six folds and refit for the new challenge. No fitted parameters or learned standardization cross a held-out scenario boundary.

## When to answer

For each arm, rank its feasible non-unknown states by posterior and round the winning confidence to ten decimal places. The highest cutoff covering **at least 50%** of its out-of-fold calibration questions is then fixed. Include whole ties. Estimate the conditional cutoff interval by resampling 24 whole scenarios 2,000 times with these predictions fixed. This interval omits model refitting. Freeze settings and the calibration digest in a local commit before public challenge inference. No challenge quotas, cutoff sweeps or retuning.

The **primary gate** requires 24 or more delivered answers out of 48, errors in at most 10% of returned answers, both correct receipts for every actual dispute, and zero visibility errors on each of out-of-fold calibration and challenge. A wrong citation is an error even if the state is right. Report false disputes separately. Effects of pair comparison and passing the gate are separate questions. A pass carries no authorization to release private material.

## Separating decisions from predictions

- Run the frozen v4 system on new cases. For each learned arm also select among feasible actions using the frozen v4 cost matrix instead of coverage, keeping its four-state posterior unchanged.
- Feed one-hot true states into v4's selector with the retrieved single-side references, with the alternative distinct pair for a disputed state, and with gold references. The last is a logic check under perfect information. A pass cannot validate the relative costs under uncertainty. Run the single-side and gold oracles on the two archived v4 collections too. Ground truth enters only diagnostics, fitting and scoring.
- Audit the archived v4 probability ceilings, observed maxima and the smallest loss difference between abstaining and answering across every feasible dependence assumption with the same marginals.
- Keep perception and choice distinct. Emit evidence references before invoking the v4 policy. No earned trust is available, so every character choice must defer, including when the observer sees both sides.

## Offline reproduction

Use the [original CPU files and isolated parser setup](receipt-recall-v3.md#reproduction). The v5 script verifies the earlier pins and does not fetch assets. Run from the repository root with the existing dependencies and the external model directory in `assets`.

```sh
set -eo pipefail
export PYTHONDONTWRITEBYTECODE=1 TOKENIZERS_PARALLELISM=false OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
study=scripts/recall-v5/pilot.py
python scripts/recall-v5/test_pilot.py
python "$study" pin | cmp - benchmarks/receipt-recall-v5.pin.json
python "$study" calibrate "$assets" | cmp - benchmarks/receipt-recall-v5.thresholds.json
python "$study" exercise "$assets" "$lock_sha" | cmp - benchmarks/receipt-recall-v5.results.json
```
