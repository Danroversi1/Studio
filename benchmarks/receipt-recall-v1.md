# Can an observer find the right past event when the words change?

**Development pilot · 24 December 2026 · Offline only.** This is a registration for a synthetic retrieval comparison. It uses no cast history, rehearsals, private exports, paid calls or runtime switches. It is separate from the unregistered v14 character study. Commit the protocol, cases, source and pin before the first score. Keep negative results.

## What is tested

Seventeen authored situations each have one answerable paraphrase and one related question whose answer is absent. These are 17 families, not 34 independent cases or 17 trained people. Each asks one observer to select among five memories. One answers the positive question. One shares misleading words. Three are unrelated. Rotate positions across cases. Receipt age and importance are authored controls. They have no behavioural interpretation.

Plant exact query matches belonging to a different observer, received later, received on the same beat or archived after the cutoff. Use Story Time to select the correct project, branch, observer, earlier story receipt and eligible archive revision and instant **before** tokenisation or embedding. Compare the candidate set with a separately enumerated visibility list. One leaked or missing candidate invalidates the comparison, even if it ranks last. The policy cannot see the label, hidden text or importance from a later event. The test uses individually tagged synthetic records only.

## Frozen comparison

Run all arms in one process. Use the same normalized unique terms and stop list. Sort ties by ID. No stemming, synonym list, reranking by the answer, tuning or retry on a miss.

1. Lexical baseline. Rank by Jaccard overlap and abstain on zero overlap.
2. Embedding. Average the first 100 coordinates of recognized words in the pinned local vectors and rank by cosine similarity. Omit unknown terms. No usable vector means no match. Require cosine of at least 0.45.
3. Combined. Apply the same cosine gate. Score 0.80 times cosine plus 0.10 times recency plus 0.10 times the importance supplied at receipt. Recency halves every seven story days since receipt. These weights and thresholds are assumptions.

The third arm adapts the three components in [Park et al., 2023, section 4.1](https://arxiv.org/abs/2304.03442). This pilot uses time since receipt and a static word-vector average. It cannot distinguish every word sense or infer a speaker’s belief. The independent relevance cutoffs can affect coverage. Report both abstention rates.

## Readout

- For k equal to 1 and 3, report recall on answerable queries including abstentions. Each has one relevant ID. Micro-precision divides correct returns by actual returned IDs on **all** queries, including false returns on empty ones. With no returns precision is undefined.
- Report the fraction of answerable queries skipped and empty queries correctly left unanswered. Keep hit ranks and false returns per family. Count ineligible candidates and omissions separately. Both must equal zero.
- To justify a new blinded comparison, an embedding arm must beat lexical recall at 1, at least match lexical precision at 1 and make no more false returns on empty queries. Compare each arm as registered. No cast scores, promotion or claims about unseen performance follow even on success.

## Reproduce

Use the repository dependencies and Node 24.24.0. Get [wink-embeddings-sg-100d 1.1.0](https://www.npmjs.com/package/wink-embeddings-sg-100d/v/1.1.0) as data only, outside Studio. The pin verifies the [publisher’s JSON digest](https://github.com/winkjs/wink-embeddings-sg-100d/blob/b0433b412c0c8d48c4587826437c4204bfefd0ab/wink-embeddings-sg-100d.json) and the reviewed source files. No weights are in this repository.

```sh
data_dir=$(mktemp -d)
npm pack --ignore-scripts --pack-destination "$data_dir" wink-embeddings-sg-100d@1.1.0
tar -xOf "$data_dir/wink-embeddings-sg-100d-1.1.0.tgz" package/wink-embeddings-sg-100d.json > "$data_dir/vectors.json"
node --import tsx scripts/receipt-recall-study.ts score "$data_dir/vectors.json"
```

The scoring command works offline with the file already present. Fixture checks use a tiny deterministic stand-in, so unit tests require no model file.

## Companion control for Marie

Hold the promise, obligation and cancellation fixed. Change only Marie’s evidence of when Johnny learned of the obligation. A dated earlier acknowledgement supports prior knowledge. A late sighting alone leaves timing unknown. Only explicit first-awareness evidence supports later discovery. Remove the clue and check that the answer returns to unknown. Contradictory records must fail. This checks what the evidence permits. A future independent policy test must record what Marie actually believes and chooses.
