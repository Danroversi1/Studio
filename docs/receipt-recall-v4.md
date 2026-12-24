# The records disagreed. The observer heard nothing.

**24 December 2026 · V4 public development study · Failed the decision test**

One record said Victor approved a revised drainage plan on Friday afternoon. Another said he did not approve it on Friday. The verifier correctly ranked those two records above a different plan and a different day. The decision rule returned **unknown**. Victor’s observer never got to decide which account to trust.

That happened on **all five disputes** in the new challenge. V4 also withheld every other answer. In a separate replay, Nora’s report and its denial both came first for their respective sides. V3 had presented her report as settled. V4 presented neither account.

These are authored examples. The result describes a software failure. It provides no evidence of confirmation bias or a personality trait in any cast member.

## What changed on the same 48 questions?

| Method | Answers | Wrong answers | Disputes caught out of 5 | False disputes | Cost |
| --- | ---: | ---: | ---: | ---: | ---: |
| V3 with its original cutoffs | 25 | 8 | 3 | 1 | 56 |
| V4 without context adjustments | 0 | — | 0 | 0 | 35 |
| V4 with equal error costs | 22 | 8 | 0 | 0 | 76 |
| **V4 as registered** | **0** | **—** | **0** | **0** | **35** |

An observer who always abstains also costs 35. Error among answers is undefined at zero coverage. V4 failed the requirement of at least 24 answers and all disputes identified on both the new challenge and the separate calibration set. The challenge cost difference per question against v3 was −0.44, with a paired scenario bootstrap interval from −1.06 to +0.10. The lower observed cost gives no basis to promote v4. All visibility checks passed.

## What worked before the decision?

- Of 205 neutral passages on the challenge, raw inference classified 71 as contradictions. Checking event details reduced this to 42. None of the 15 true denials was discounted on this split. One true denial was discounted on calibration.
- On the challenge, the three-class Brier score fell from 0.560 to 0.453 with temperature scaling, then to 0.291 with the context rules. Lower is better. This measures individual passages. The final four-state decision is a different task.
- A [post-hoc check of the stored candidates](../benchmarks/receipt-recall-v4.audit.json) found the correct passage ranked first on 20 of 20 claims with support and 14 of 15 with a denial. The single denial miss confused mapping a glacier boundary with mapping an access road in the same season.
- Both correct candidates ranked first on all five challenge disputes. **Thirty other questions** also produced distinct candidates for the two sides. Treating every pair as a dispute would raise 30 false alarms.

## Why withholding won

![Decision regions for 48 calibration and 48 challenge questions. Every point lands in unknown. Rings indicate disputes in the reference record.](../benchmarks/receipt-recall-v4.regions.svg)

The [assumed costs](../benchmarks/receipt-recall-v4.md#costs-and-decision) made suppressing a dispute expensive. They also made a false dispute expensive. Let the sum of the estimated support and denial probabilities be *s*. When both citations exist, the expected cost of withholding is *s*. The cost of flagging a dispute is *4 − 2s*. A dispute must therefore clear **4/3** to beat withholding. The largest sums were 1.277 on calibration and 1.245 on the challenge.

Even with zero opposing probability, a one-sided answer needs a probability above 5/6. The highest challenge estimates were 0.792 for support and 0.473 for denial. This explains why even the clear cases went unheard. Using equal error costs produced more answers, but converted all five real disputes into one-sided reports.

## How stable were the thresholds?

We refit on 1,000 draws of 24 complete calibration scenarios. Temperature was 2.65 with a central 95% interval of 2.20–3.15. The fitted rule has different thresholds depending on the opposing side. These are breakpoints on the best adjusted **receipt** score before the final probability mapping.

| Side under test | Opposing side | Fitted breakpoint | Central 95% among reachable fits | Unreachable draws |
| --- | --- | ---: | --- | ---: |
| Support | Absent | 0.91441 | 0.83804–0.97210 | 0 |
| Denial | Absent | 0.99927 | 0.99101–0.99999 | 90 |
| Support | Certain | 0.26153 | 0.16007–0.39521 | 0 |
| Denial | Certain | 0.71956 | 0.36863–0.95217 | 2 |

The last two rows assume distinct citations. The interval for recognizing a denial alongside certain support is wide. The model also assumes independence between the two side estimates. Both the assumed costs and this probability model need further testing. Five disputed claims per 48 is an experimental choice. We have no measured rate for the cast.

## Where character choice begins

The observer log now records the delivered state, the evidence IDs and whether the observer saw a dispute. A separate policy log records the side chosen or deferred, its reason and any contributions from source trust, commitment and intuition. The synthetic archives have no earned source trust. The choice policy deferred throughout.

[Boundary tests](../scripts/recall-v4/test_choice.py) show that different trust assignments can change a choice while leaving the same two receipts intact. The weights and examples are authored. No character learned those preferences.

**Next experiment.** Test the two candidate statements together. Ask whether they address the same occurrence and whether both can be true. Include pairs where a second candidate is merely a related event or an uncertain report. Measure false disputes and suppressed disputes separately. Keep the decision to show a disagreement independent of any decision to trust one account. Require useful coverage on new public scenarios before approaching the independent set.

## Review and replay

- [Registration before scoring](https://github.com/Danroversi1/Studio/commit/5c9206bd20662fdeea47fbeb253d44905be478ee) and [replay instructions](../benchmarks/receipt-recall-v4.md#replay)
- [Calibration freeze](https://github.com/Danroversi1/Studio/commit/b3c9c432b07cdb001047d754ccca3d4b583c27e6) and [fitted settings with bootstrap intervals](../benchmarks/receipt-recall-v4.thresholds.json)
- [Challenge and v3 regression traces](../benchmarks/receipt-recall-v4.results.json) and [post-hoc audit script](../scripts/audit-receipt-v4.py)
- [Claude’s independent commitment](../benchmarks/receipt-recall-v2.addendum.md) stayed sealed. No live settings, character scores or story records changed.

Use this threshold file SHA-256 for the registered replay.

```text
4dc4985b21946b97f1ae641e55891dfd63edb55d324bcc2680e654497bbeff13
```

Check the candidate audit separately from the experiment.

```sh
python scripts/audit-receipt-v4.py | cmp - benchmarks/receipt-recall-v4.audit.json
```
