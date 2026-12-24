# A character can cite the right memory and still give the wrong answer

**24 December 2026 · Public offline development test · Failed the conflict check**

Two receipts were visible. One said Nora reported a tenant’s deposit to staff. The other said she never reported it. The system cited the first and answered as if the matter were settled. The denial scored 0.983018, below the frozen threshold of 0.998793. No memory was hidden or excluded in this example.

This is an authored test, outside the story. The useful distinction for a director is between a character who only heard one account and a character who heard both and chose a side. The current engine can erase that distinction before the character makes a choice.

## How often did that happen?

On the public challenge the registered method returned 10 supporting citations and five opposing citations. **Every returned citation was relevant to its side.** Together they produced 13 answers. Ten gave the complete evidence and three missed a denial. The system declined the remaining 11 questions. It found both sides of two of the six disputes.

| Actual evidence | Returned support only | Returned denial only | Flagged conflict | Abstained |
| --- | ---: | ---: | ---: | ---: |
| Support only | 5 | 0 | 0 | 1 |
| Denial only | 0 | 3 | 0 | 3 |
| Conflicting accounts | 3 | 0 | 2 | 1 |
| No evidence either way | 0 | 0 | 0 | 6 |

We required at least 12 answers per split, at most 10% errors among answers, every dispute flagged and zero visibility errors. Calibration produced 16 answers with five errors (31.3%). The challenge produced 13 with three errors (23.1%). Both missed four disputes. Visibility checks passed. No method cleared both gates.

## Finding evidence and judging it

Two assistants using the same underlying model prepared the public sets in separate sessions. Each contains 12 distinct scenarios, 24 questions and five visible receipts per scenario. Each has the same mix of evidence states. These are small constructed cases with unusually frequent conflicts. The question format is restricted to a named person and a yes/no proposition. The public cases were inspected before registration. The [independent set](../benchmarks/receipt-recall-v2.addendum.md) stayed sealed.

| Public challenge method | Correct support citations / returned | Correct denials / returned | Complete answers / returned | Disputes flagged / 6 |
| --- | ---: | ---: | ---: | ---: |
| Sentence similarity | 2 / 2 | — | — | — |
| NLI on the first three | 10 / 10 | 4 / 4 | 9 / 12 | 2 |
| NLI on all five | 10 / 10 | 6 / 6 | 11 / 14 | 2 |
| Filter then first three | 10 / 10 | 5 / 5 | 10 / 13 | 2 |
| **Filter then verify all** | **10 / 10** | **5 / 5** | **10 / 13** | **2** |

NLI means natural language inference. The verifier compares each visible memory with the claim expressed in the question. Support and denial have independent cutoffs. A conflict returns two citations for one question. The similarity baseline only retrieves support. The study did not select a new primary method from the comparison rows.

### What the shortlist lost

| Evidence sought | No filter, first 1 / 3 / 5 | Filtered, first 1 / 3 / 5 |
| --- | ---: | ---: |
| Support, out of 12 | 7 / 12 / 12 | 10 / 12 / 12 |
| Denial, out of 12 | 3 / 8 / 12 | 3 / 10 / 11 |

All five unfiltered candidates contained the opposing evidence in every dispute. Among the six conflicts, Leon and June had both sides returned. For Omar, Nora and Jalen the correct denial fell below the cutoff, leaving a one-sided answer. For Bea both sides fell below their cutoffs. On the full 120 unfiltered pairs the highest raw class was contradiction for **41 of 96 neutral passages**. A different occasion can look like an explicit denial to the model. These scores are model outputs, with no guarantee of calibrated probabilities.

### Where hard filters went wrong

- The parser combined a weekday and a name in “On Saturday afternoon Lila did not rent a velvet cape.” It extracted the actor as “saturday lila”. The filter excluded a true denial with score 0.999022. Without filtering it was returned.
- In the old calibration set, Mina lending Theo a cart is the same transaction as Theo borrowing it from Mina. Rejecting the grammatical subject mismatch lost the right memory. On the 17 original cases, both retrieval variants kept 5 / 17 / 17 correct at ranks 1 / 3 / 5. On v2’s eight near misses, both kept 0 / 1 / 8. Those open questions received retrieval scores only.

## Next test

Keep the Story Time access checks absolute. Treat parsed names and times as fallible unless corroborated by explicit fields. Check the remaining candidates for opposing evidence before committing to one side. Calibrate the final decision jointly, counting a suppressed dispute as an error. Compare this with the frozen v3 method on new public cases including paraphrased denials, uncertain sources and a more ordinary rate of disagreement. Preserve a separate unknown state. A withheld answer should never certify safety.

The next experiment needs a new registration. No holdout release, character upgrade, live simulation change or longer-history claim follows from this result.

## Reproducibility

- [Registration](https://github.com/Danroversi1/Studio/commit/6ad2cfcb78123d7a6c2d1512ca3598dcb293729c) and [protocol with replay commands](../benchmarks/receipt-recall-v3.md)
- [Threshold freeze before challenge scoring](https://github.com/Danroversi1/Studio/commit/8b0f62ec1d438c9ae89a51549783a5fe63a7c93c) and [calibration curves](../benchmarks/receipt-recall-v3.thresholds.json)
- [Public predictions, exposure checks and curves](../benchmarks/receipt-recall-v3.results.json) and [public challenge labels](../benchmarks/receipt-recall-v3.challenge.json)
- [Pinned CPU assets](../scripts/recall-v3/assets.json) and [NLI model card](https://huggingface.co/cross-encoder/nli-deberta-v3-small/blob/fa2804872c3b4bd748f38c0185cc85775361e735/README.md)

Published threshold file SHA-256 for replay

```text
4a2dc3e1dddfeccb3c047d602839bdd322cc995b08c632c6c2e06213f82c6fc0
```

The challenge contains the full per-cutoff counts for each side. For all five unfiltered candidates, area under the risk–coverage curve was 0.1824 for support and 0.1733 for denial. For the primary filtered method, the corresponding partial areas were 0.1616 and 0.1798 over 23/24 coverage. One question had no surviving candidate. These partial areas have a different range and cannot be compared directly with full areas.
