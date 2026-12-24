# Which memory answers this question?

**24 December 2026 · Offline retrieval pilot v2 · Register before scoring.** This measures retrieval from synthetic personal records. It has no Studio runtime, schedule, API or model-service access. A result cannot upgrade a cast member, establish a personality trait or promote a matcher into production.

## Claims at risk

The [first pilot](../docs/receipt-recall-pilot.md) repeated words without preserving their order. Its four correct first choices depended on authored importance. Its cutoff admitted an answer on every empty query. That result alone cannot identify a cause such as the distribution of vector directions. Test whether a sentence encoder brings the right record into the first three, whether reading the question and passage together moves it to first, and when the system should abstain.

## Four separate collections

| Collection | Families | Permitted use |
| --- | ---: | --- |
| [Calibration](receipt-recall-v2.calibration.json) | 16 | Choose cutoffs here only. Four families each on event, date, source and role or negation. |
| [Regression](receipt-recall-v1.json) | 17 | Repeat the old question and five memories exactly. Historical v1 results remain frozen. |
| [Challenge](receipt-recall-v2.challenge.json) | 8 | Two new authored cases per confusion type, in the order above. Diagnostic only. |
| Independent holdout | 20 planned | Claude authors five new families per type blind to predictions. Never use these to tune. |

One family has five visible memories, one answerable paraphrase with **one** evidential match, and one related question with **no** answer. The inputs for the first two new public sets use the order question, evidence, four near misses, empty question. Rotate evidence position across the five slots. V1 keeps its original distractors. No family counts as two independent situations.

## Fixed comparison

Use the same input projection for all methods. A synthetic test inserts four hidden exact-text matches into the synthetic archive, belonging to another reader, a later receipt, a simultaneous receipt and an archive revision after the cut. The Story Time reader must recover precisely the five permitted records and their original text before tokenization. A leak, omission, substitution or change of shortlist invalidates the entire comparison. An in-scope passage describing a different event, a different day or a different source is a legitimate distractor. No importance, recency, archive metadata, answer key or character names from hidden records enter the models.

1. **Lexical** uses the original unique-term Jaccard baseline and omits zero overlap.
2. **Sentence** uses [all-MiniLM-L6-v2](https://huggingface.co/Xenova/all-MiniLM-L6-v2/tree/751bff37182d3f1213fa05d7196b954e230abad9) on the complete question and each visible text separately. Mean-pool all unpadded final token states, L2-normalize and rank by cosine.
3. **Reranked** gives only the first three sentence candidates to [MS MARCO MiniLM-L6-v2](https://huggingface.co/cross-encoder/ms-marco-MiniLM-L6-v2/tree/233902d25c440f23af6f7d6e94d2946bac0bee0a). Rank by the single raw logit for each question–passage pair. This score measures relevance, not the probability that the passage entails an answer.

Use CPU ONNX Runtime, one item at a time and one thread per session. Reject excessive length rather than truncate. Round scores to six decimals and break ties by opaque passage ID. Both Transformers tokenize the original ordered text. Apply no threshold before shortlisting. A reranker cannot improve raw recall at three.

## Calibration and outcomes

For each arm use every distinct best calibration score as a possible cutoff, plus abstain everywhere. Return the first result if its score meets or exceeds the cutoff. Maximize the number of correct first answers plus correct empty abstentions. Break ties by fewer false returns on empty queries, fewer wrong answers on answerable queries, then the higher cutoff. A null cutoff abstains everywhere. Commit the thresholds and publish their digest **before** scoring regression, challenge or holdout. Do not revise them in this study.

Report results by collection, never pooled. Raw recall at 1 and 3 is the number of answerable questions with the right memory in that prefix divided by answerable questions. Report rescues, regressions and shortlist misses on the same families. After thresholding, report correct returns, wrong returns and abstentions on answerable questions, plus false returns and correct abstentions on empty questions. Precision divides correct returns by all actual returns and is undefined if none are returned.

**Primary decision on the independent holdout only.** The reranker must make more correct returns than each other arm and no more wrong returns on either answerable or empty questions. Require zero visibility errors. A pass warrants further study only. Report all results even on a miss. Small authored samples cannot establish deployment accuracy. If the blind set is missing or compromised, leave the decision pending.

## Independent handoff

Use two separate UTF-8 JSON files outside the checkout. Serialize both once and retain the exact bytes. Give the reviewer the two SHA-256 digests before releasing inputs, then the inputs **without the key** after the thresholds are locked. Release the key only after receiving the digest of the saved prediction file.

- Inputs are an array of 20 objects. Each has exactly `id`, `memories` and `queries`. Each memory or query has only `id` and `text`. Five memories and two queries per family. Shuffle both lists. Use opaque ASCII letters, digits, underscore or hyphen, 1–24 characters. Family IDs and query IDs must each be unique across the file. Memory IDs need only be unique inside a family.
- The key is one flat object mapping every query ID to a memory ID in that family or JSON `null`. Exactly one null per family. Supply no other fields. A source or day is relevant only if both question and remembered wording make it identifiable.
- Use original, short, single-sentence English texts, at most 480 characters each. Check for ambiguous answers, contradictions and semantic overlap with development cases independently. The loader also rejects exact normalized duplicates. No real private data or copied scenes. Keep input, key and predictions outside the public repository.

## Reproduce

Install repository dependencies. Use Python 3.12, Node 24.24.0 and the [pinned CPU packages](../scripts/recall-v2/requirements.txt). The [asset manifest](receipt-recall-v2.pin.json) maps filenames to public Hugging Face paths and SHA-256 values. Provision those four files separately in an external directory. The ranker only reads local files. It neither downloads weights nor calls a hosted model.

```sh
export PYTHONDONTWRITEBYTECODE=1 TOKENIZERS_PARALLELISM=false OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
tool=scripts/recall-v2/run.py
python scripts/recall-v2/test_protocol.py
python "$tool" pin | cmp - benchmarks/receipt-recall-v2.pin.json
python "$tool" calibrate "$assets" | cmp - benchmarks/receipt-recall-v2.thresholds.json
python "$tool" exercise "$assets" | cmp - benchmarks/receipt-recall-v2.results.json
```

For the independent check, compare the threshold digest against its published value. Only after printing the prediction digest should the answer file become available.

```sh
python "$tool" blind-rank "$assets" "$lock_sha" "$questions" "$questions_sha" "$key_sha" > "$predictions"
sha256sum "$predictions"
python "$tool" blind-score "$predictions" "$predictions_sha" "$questions" "$key" "$lock_sha"
```

A separate reviewer must verify the order of the handoff. File hashes establish identity, not who had access beforehand.
