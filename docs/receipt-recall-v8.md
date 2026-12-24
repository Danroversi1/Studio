# A silver pocket watch became “silver”

24 December 2026 · Studio · Offline memory research

Two reports disagreed about Ronan Caldris inspecting a silver pocket watch. One placed the inspection on Monday evening. The other denied it for the entire day. The reader understood the time conflict and returned the correct reports. But it stored only “silver” as the object in the question and both reports. That would leave it unable to distinguish a silver watch from a silver ring.

**Neither study passed.** The interval check recovered eight disagreements in the second packet that an equal-window check missed. Extracting the whole object remains unreliable. Keep this experiment out of the live engine and keep the independent 24 families sealed.

## What was tested

The reader is given two fictional reports. Can it tell whether one supports the question and the other denies it? This tests the interpretation of supplied evidence. It does not test retrieval from a long archive, character belief, training on witnessed episodes or real-world behaviour.

The [first registration](../benchmarks/receipt-recall-v8.md) froze 3,216 synthetic training examples, local span, action and stance classifiers, interval rules and separate input and key digests. The [follow-up](../benchmarks/receipt-recall-v8b.md) kept the fitted v8 weights, added a learned full-name recognizer and tested bounded times. Different writers produced separate, unseen 64-case packets. Each set was predicted before grading. The first failed test informed the next design. The strongest comparison uses the same second packet for every arm.

| Measure | V8 on its first packet | V8b on its fresh packet | Required |
| --- | ---: | ---: | ---: |
| Exact ordered disagreements | 0/32 | 18/32 | ≥26 |
| Supporting report first | 0/16 | 9/16 | ≥12 |
| Supporting report second | 0/16 | 9/16 | ≥12 |
| Spurious disagreements | 0/32 | 0/32 | ≤3 |
| Compatible controls with all fields filled | 0/16 | 13/16 | ≥12 |
| Unresolved controls with all fields filled | 0/16 | 0/16 | Descriptive |
| Visibility violations | 0 | 0 | 0 |

V8 withheld every report in the first packet. All characters had full names. The training examples used single names and the validator accepted only one word for an actor. The follow-up therefore tests full identities explicitly, including same-first-name development pairs. The v8b ordered link rate was 56.3% with a descriptive 95% Wilson interval of 39.3–71.8%. For zero false links the corresponding interval is 0–10.7%. Unparsed evidence can also lead to silence. The absence of false links cannot establish that every control was understood.

## What helped on the same second packet?

| Comparison | Exact out of 32 | False out of 32 | All fields filled out of 64 |
| --- | ---: | ---: | ---: |
| Original v8 | 0 | 0 | 0 |
| Full-name adapter alone | 16 | 0 | 28 |
| Full names, bounded time and learned extraction | 18 | 0 | 34 |
| Full names, bounded time and rule fallback alone | 0 | 0 | 2 |
| Combined method with only equal windows | 10 | 0 | 34 |
| **V8b combined method** | **18** | **0** | **34** |

The rule comparator here includes the learned name adapter. The fallback added no links over the trained method on this sample. Of 128 reports, 82 yielded learned readings and 46 were withheld. Requiring exact window equality lost eight links and gained none. All eight are counted by the registered pairing metric, including cases with a shortened object.

The controlled checks were easier. Both primary methods linked 188/192 disagreements with zero false links among 192 controls. The exact-pair rate was 97.9% with a 95% interval of 93.75–100% from 2,000 whole-template resamples of 32 clusters. V8b's three groups yielded 62/64 with event metadata, 62/64 with time in the wording and 64/64 for physical occupancy. The two worded and metadata conditions used the same inspection claims at different levels of explicit timing. Requiring exact equality found no links in either inspection condition.

## Audit after grading

Two independent reads of the saved outputs confirmed 18 exact citation pairs. In seven, all three readings lost part of the same object. This leaves **11 of 32 disputes with a correct link and the complete object**, including all nine credited room cases and two of nine credited inspections. This stricter count was added after the test. It does not replace the original score or represent a fresh evaluation.

| V8b case, one-based | Object in the reports | Extracted value |
| ---: | --- | --- |
| 12 | blue mail cart | blue |
| 35 | west clock face | west |
| 38 | silver pocket watch | silver |
| 49 | main attic window | main |
| 51 | south pier ladder | south |
| 53 | red cargo bicycle | red cargo |
| 62 | east sluice gate | east |

Of the 14 misses, 11 lacked at least one reading. Three returned fields yet still failed. Two extracted inconsistent objects. In case 41 the reader treated “stayed out of Room 81” as presence. A separate code review found that “no later than” can be mistaken for a negation. Neither new wording packet should be reused as an independent test.

The most informative next test holds the adjective fixed and changes the head noun, then reverses that manipulation. Require the correct actor, action, full object, time bounds, quantifier, polarity and source on each statement before awarding semantic credit. Treat object fragments as unresolved, preserve the original report, and score recall separately. Include same-name identities, negative idioms and time qualifiers. Use fresh independent wording after locking those metrics.

## Time and access

Story Time stores ordered day and beat stamps. It does not prescribe minutes. In this synthetic week one beat means one minute, Monday is day 1 and windows exclude the final endpoint. A known event window travels inside a checked fact. When it is absent, the time parser can use an explicit textual scope. The report date and receipt date never fill in the missing event date. A contradictory embedded clock or unsupported time is cause to withhold. Only the offline fixtures use this mapping.

The underlying question is whether a positive observation can still be true if the denial is true. If a positive inspection occurred sometime Thursday morning, an all-Thursday denial rules it out. A Thursday observation and a morning-only denial could both hold. For ordered answers, the positive interval must fit the question and the denial must cover the question. Two different room values also conflict at a single instant under the explicit disjoint-room assumption. Logical tests cover all 13 interval relations and 9,261 ordered combinations over six beats.

Each new packet contained 128 eligible reports and 256 planted exclusions. The projector checked reader, project, branch, occurrence, receipt, event metadata, source and cutoff before analysis. The simulated receipt ledger materializes the registered readings once per receipt and model version in memory, before reading questions. The received text remains accessible even when its structured claim is withheld. This is an offline replay of a writer contract. No permanent live writer, approved story change or cast update was introduced.

## Optional budget for Dan

Studio's [checked-in estimate](../lib/ai/pricing.ts) assigns its Haiku entry $0.10 per million input tokens and $0.50 per million output tokens. For a hypothetical 500 input and 100 output tokens per receipt, the estimate is $0.0001 per receipt, $0.10 per 1,000 or $1 per 10,000, before retries or additional context. These are repository assumptions, not a current vendor quote or measured token use. No hosted model was called or integrated. There is no evidence here of a quality advantage. Any hosted comparison would require separate approval and a new test set.

## Verification

| Stage | V8 | V8b |
| --- | --- | --- |
| Local registration | c8368c8 | 940a615 |
| Local model fingerprint | f2fd335 | 175bdcd |
| Prediction commitment | 7d5e36a | a135570 |
| Graded result | [1912e0b](../benchmarks/receipt-recall-v8.grade.json) | [c76b4c2](../benchmarks/receipt-recall-v8b.grade.json) |

Use a checkout with the Studio Node dependencies, Python 3.12, NumPy 2.3.5, SciPy 1.17.0, scikit-learn 1.8.0 and threadpoolctl 3.6.0. The scripts fit locally. Verification below checks each frozen fit and the controlled examples, then grades only the already committed predictions. It never makes fresh predictions on the used independent sets. The review page also verifies the digests and recounts the ordered matches directly.

```sh
set -eo pipefail
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 PYTHONDONTWRITEBYTECODE=1
for spec in v8/study8 v8b/transfer
do
  code="scripts/recall-$spec.py"
  base="benchmarks/receipt-recall-${spec%/*}"
  python -m unittest discover -s "${code%/*}" -p 'test_*.py'
  python "$code" pin | cmp - "$base.pin.json"
  python "$code" fit | cmp - "$base.model.json"
  python "$code" development | cmp - "$base.development.json"
  python "$code" grade "$base.key.json" | cmp - "$base.grade.json"
done
python scripts/review-receipt-v8.py > receipt-recall-v8.html
```
