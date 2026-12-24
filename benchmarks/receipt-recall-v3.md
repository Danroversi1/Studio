# Can a character tell evidence from a similar memory?

**24 December 2026 · Offline v3 registration before inference**

Can a character find a receipt that supports a claim and also notice when a second receipt denies it? The [previous study](../docs/receipt-recall-v2.md) lost seven of eight difficult answers before verification. Its search reranker judged relevance. Here the verifier must distinguish support, explicit contradiction and insufficient evidence.

## Boundaries

All work is offline on synthetic data. No live reads, rehearsal, stored lesson, hosted model or cast score. The [24-family independent commitment](receipt-recall-v2.addendum.md) remains sealed. These scripts have no holdout mode. The 24 newly authored **public** families below are unrelated to that commitment. Even a development pass requires a separate blind protocol. These yes/no probes cannot by themselves verify an unrestricted question asking who or why.

## Registered collections

Use [12 calibration families](receipt-recall-v3.calibration.json) and [12 separately authored development challenges](receipt-recall-v3.challenge.json). Both were inspected before registration. Each crosses event, time, reporter and negation errors with three bins of shared vocabulary. Apply v2 Jaccard to the supported question. The correct memory scores above, within or below a ±0.04 band around the best distractor. This balances overlap categories. Sentence length and wording may still be correlated with the answer. In source cases calibration changes the reporter and challenge changes the content. This deliberate distribution shift limits causal claims.

Five independent memories per family may disagree. Each pair of questions asks for a positive claim. The family is the sampling unit. Each split has six supported, six denied, six disputed and six unknown claims. A denial needs actual opposing evidence. Renting a cape on Monday evening is neutral on whether it was also rented that afternoon. An explicit denial about the afternoon contradicts that claim. A disputed claim requires *both* citations. No majority vote resolves the dispute.

Permute memories and questions with the frozen split-specific seed. Keep every label and type outside model input. Audit all visible receipt IDs, text, observer and provenance against a separate expected list. The Story Time projection must exclude exact matches from another reader, a later receipt, a simultaneous receipt and a later revision. Abort on any discrepancy.

## What is tested

1. Replay the parser once per visible receipt, in isolation before processing the questions. Keep the actor, action, object, reporting speaker, negation cue and time words as extracted features. The reader is the observer. A provenance type or reference by itself does not name the speaker. An occurrence and a receipt have separate clocks. The public fixture dates are synthetic archive positions, never evidence about weekdays or time of day.
2. Convert only the registered form “Did Ana phone Pat?” to “Ana did phone Pat.” No answer text enters that conversion. Rank on the original question with the same MiniLM sentence encoder as v2. Give the DeBERTa NLI model a memory as premise and the statement as hypothesis. Score every visible pair for a diagnostic control. The pinned order is contradiction, entailment, neutral. Use six-decimal scores and opaque ID tie breaks.
3. Compare the sentence-only baseline for support with NLI on the top three and on all five, both with and without the hard filter. The filter removes incompatible explicit clock, provenance, named actor, speaker, weekday, day part or season values before forming the shortlist. Missing slots pass. Direction, action, object and negation remain for the verifier. A rejected pair cannot count as a denial. All arms reuse the same per-pair scores, so this measures selection, not latency. Named clock and provenance selectors are unit-tested only. The natural questions supply no archive IDs.
4. Separately report candidate hits at 1, 3 and 5 for both signs before and after filtering. Replay the old 17, eight and 16 families for sentence retrieval only. Do not manufacture claims from their answer keys. No conclusions about longer histories follow from five visible receipts.

## Decision rule

For each method and each sign independently, take the highest-scoring receipt, or abstain if none exists. Sweep all distinct best scores including whole ties. A wrong receipt or a return where no such evidence exists is an error. Report each curve as rows of cutoff, returns, wrong reference, false return. Risk divides the last two counts combined by returns and is undefined with no returns. Coverage divides returns by all questions. The attained area sums each coverage increment times its resulting risk. It is a full AURC only at full attainable coverage.

On calibration only, maximize positive coverage at empirical risk ≤10%. NLI also requires probability above 0.5 so a single memory cannot supply both sides. Infeasibility freezes that side silent. Publish thresholds and SHA-256 before scoring the challenge. Do not adjust after seeing challenge performance. These are small-sample diagnostics without a statistical guarantee.

**Primary method** is the structured filter with all remaining candidates verified. Treat the other methods as ablations. Combine the two evidence returns into supported, denied, conflict or unknown. Unknown counts as abstention, even when correct. A wrong state or a wrong reference makes the whole answer wrong. Require at least 12 of 24 questions answered, at most 10% errors among returns, zero missed conflicts and zero visibility errors on **each** split. No switching winners after scoring. No authorization to unseal follows from this gate.

## Reproduction

Use Python 3.12, Node 24.24.0, repository dependencies and [the v2 CPU package versions](../scripts/recall-v2/requirements.txt). Provision the six [hash-pinned assets](../scripts/recall-v3/assets.json) outside Git under their manifest names from the listed paths relative to https://huggingface.co/. Verify digests before installing. The English parser uses a separate dependency directory. Code and labels are pinned by the registration manifest.

```sh
export PYTHONDONTWRITEBYTECODE=1 TOKENIZERS_PARALLELISM=false OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
python -m pip install --only-binary=:all: --target "$assets/nlp" numpy==1.26.4 spacy==3.7.5 "$assets/en_core_web_sm-3.7.1-py3-none-any.whl"
study=scripts/recall-v3/study.py
python scripts/recall-v3/test_study.py
python "$study" pin | cmp - benchmarks/receipt-recall-v3.pin.json
python "$study" calibrate "$assets" | cmp - benchmarks/receipt-recall-v3.thresholds.json
python "$study" exercise "$assets" "$published_lock_sha" | cmp - benchmarks/receipt-recall-v3.results.json
```
