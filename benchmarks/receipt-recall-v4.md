# Will the character hear both sides?

**24 December 2026 · V4 public offline registration before model scoring**

The [v3 test](../docs/receipt-recall-v3.md) let a real citation stand for a settled answer while a denial was visible. Its support cutoff was 0.634250. The much higher 0.998793 cutoff was for denial. This experiment tests whether evaluating the whole set preserves a dispute, and records any extra false alarms.

## What counts as evidence

Use the [public calibration](receipt-recall-v4.calibration.json) and [public challenge](receipt-recall-v4.challenge.json) separately. Two assistants using the same underlying model wrote different scenarios. We reviewed wording and labels before freezing. Each set contains 24 scenarios with two positive yes/no claims and five memories apiece. Labels E, C and N mean that the passage supports, contradicts or leaves open the claim. No claim has more than one gold citation per side. Denying a different occasion leaves the current one open. The content of a report and the identity of its speaker are separate questions.

Each set has 15 support-only claims, 10 denial-only claims, 5 disputes and 18 unknowns. Five disputes per 48 claims is an assumed frequency below v3's six per 24. We have no measured prevalence in real rehearsals. Both sets include paraphrased denials and uncertain attribution. This is a controlled development study. Claude’s [independent 24-family file](receipt-recall-v2.addendum.md) stays sealed and has no loader here. No live engine calls, stored lessons or named character profiles.

## Frozen perception rule

1. Shuffle questions and memories by split. Preserve v3's private Story Time projection. Fail on any missing or extra ID, wrong receipt text, reader, timestamp or provenance. Hidden exact matches remain inaccessible. Extract receipt fields before processing queries. No label, choice input or author position enters inference.
2. Score all five visible passages with the same pinned local DeBERTa model. Retain three raw logits. Fit one temperature on calibration by minimizing three-class negative log likelihood on a 0.50 to 8.00 grid spaced by 0.05, choosing the smaller temperature in a tie. Measure multiclass Brier loss and report raw, scaled and context-adjusted confusion counts in contradiction, entailment, neutral order.
3. Parsed slots never remove a receipt in the new arms. [The frozen heuristic](../scripts/recall-v4/inputs.py) transfers denial probability to neutral. A conflicting weekday, day part, season, explicit incompatible object qualifier or competing named subject with the queried name absent transfers all of it. A possible role reversal, disjoint object wording for the same action or a hedge transfers half, once. Strong takes precedence. Missing values alone do nothing. Support scores stay available. These are fallible English heuristics, not established event identity. Measure how often true evidence is discounted.
4. For each side, take the highest adjusted score across the set, breaking ties by shuffled ID. Calibrate the chance that the set contains that side using a monotone logistic fit on the clipped best log odds (±12 divided by four), with a unit L2 penalty including the intercept. Negative slopes revert to an intercept-only fit. No nonzero candidate means no citation and zero probability on that side. Fit a separate version without the transfer rule on the same calibration cases.
5. Multiply the two Bernoulli probabilities to form an approximate distribution over the four states. Conditional independence is an assumption. Minimize expected cost over actions with adequate references. Delivering a dispute requires distinct citations. Ties prefer unknown, dispute, support, then denial. Unknown abstains without resolving the facts.

## Costs and decision

The costs below are authored judgments in arbitrary units. Rows describe the reference record and columns describe what the observer receives.

| Actual evidence | Unknown | Supported | Denied | Disputed |
| --- | ---: | ---: | ---: | ---: |
| Unknown | 0 | 5 | 5 | 4 |
| Supported | 1 | 0 | 6 | 2 |
| Denied | 1 | 6 | 0 | 2 |
| Disputed | 2 | 10 | 10 | 0 |

Count a correct state with a bad citation as an error costing five. Correct dispute recognition requires both correct references. Report answers, errors among answers, missed disputes including abstentions, false disputes, cost and the full state matrix. Compare with frozen v3 filtering and separate cutoffs, with the independently calibrated no-context arm and with uniform error costs using the primary fit. Evaluate all arms against the same table. No method replacement after seeing scores.

**Primary gate.** On each of the two new splits require at least 24 answers, at most 10% errors among answers, no missed disputes, no visibility errors and strictly less total cost than v3 on that split. Replay the old v3 challenge separately as a regression. Confirm its original decision counts and error IDs. A pass grants no release, cast score, deployment or permission to reveal data.

## Uncertainty and choice

Refit temperature and both primary sign models on 1,000 bootstrap draws of 24 whole calibration scenarios with replacement. Give the median and central 95% interval. There is no single acceptance threshold. Report breakpoints on the best adjusted receipt score when the opposite side is absent (posterior boundary 5/6) and when it is certain with a distinct receipt (dispute boundary 1/3). Count unattainable breakpoints separately. Quantiles condition on reachability. For cost differences against v3 resample whole scenarios in pairs 2,000 times with fits fixed. These small-sample intervals are descriptive.

Persist perception as a state and references, then separately audit the [illustrative choice policy](../scripts/recall-v4/choice.py). The fixtures supply no prior trust, so the policy must defer. Synthetic tests alone vary trust, commitment and intuition on the same evidence. The two 0.10 weights are illustrative and have no standing as learned behaviour. No factual verdict or character preference is inferred.

## Replay

Use the [same local model files, Python, Node and isolated parser environment as v3](receipt-recall-v3.md#reproduction). Publish the registration first. Save the calibration output and publish its SHA-256 before running either challenge. From the repository root use the following commands.

```sh
export PYTHONDONTWRITEBYTECODE=1 TOKENIZERS_PARALLELISM=false OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
study=scripts/recall-v4/experiment.py
python -m unittest discover -s scripts/recall-v4 -p 'test_*.py'
python "$study" pin | cmp - benchmarks/receipt-recall-v4.pin.json
python "$study" calibrate "$assets" | cmp - benchmarks/receipt-recall-v4.thresholds.json
python "$study" exercise "$assets" "$published_lock_sha" | cmp - benchmarks/receipt-recall-v4.results.json
```

## Research context

- [de Marneffe, Rafferty and Manning (2008)](https://aclanthology.org/P08-1118/) and [Bowman et al. (2015)](https://aclanthology.org/D15-1075/) discuss event identity in contradiction and inference. They do not identify the cause of our v3 errors.
- [Guo et al. (2017)](https://proceedings.mlr.press/v70/guo17a.html) motivates testing temperature scaling. We measure calibration again on the public challenge.
- [Thorne et al. (2018)](https://aclanthology.org/N18-1074/) links factual verification to evidence. The fourth state, assumptions and costs here belong to this experiment.
