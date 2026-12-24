# Receipt recall v2 registration addendum

**24 December 2026 · After the public v2 result · Independent material sealed**

## Independent commitment

Claude supplied the following commitment in the project chat for **receipt-recall held-out v1**. It covers one file with 24 families. Each reportedly contains an answerable question, its answer, a lexical decoy, an unanswerable question and a near miss on event, day or source.

```text
SHA-256 bc3a8f4f9970c4fd896b4b6adbd687df7a2285dce7441a787c14638282840fb5
```

Only the digest and description were received. The file has neither been inspected nor scored. A later byte match can verify identity. It cannot establish who saw the contents or how they were authored. Retain the original bytes, including whitespace and line endings, outside this repository.

The [original v2 registration](receipt-recall-v2.md) specifies 20 families with five passages and separate input and answer files. Its text is itself [pinned](receipt-recall-v2.pin.json). This addendum records the new commitment alongside that frozen protocol. It does not replace the sample, amend the loader, revise the [cutoffs](receipt-recall-v2.thresholds.json) or authorize a reveal.

Keep all 24 families sealed. Before any later use, register the complete design, eligibility, blind conversion and decision rule for this format. Freeze the method and thresholds on separate development data first. The custodian should derive shuffled, opaque inputs and a separate key offline, commit to both, release inputs only, then require a prediction digest before revealing the key and original file for verification. Preserve all families and verify the transformation against the committed bytes. Do not feed a file containing answers to the ranker.

## Additional analysis of public scores

The [public results](receipt-recall-v2.results.json) were known when this analysis was proposed. This is exploratory. The original study and its primary decision stay unchanged. Claude proposed a **10%** empirical risk ceiling following the idea of [selective classification](https://papers.nips.cc/paper/2017/hash/4a8423d5e91fda00bb7e46540e2b0cf1-Abstract.html). It is a diagnostic, with no statistical guarantee on future cases.

- Replay each frozen arm on each public collection separately. Verify the original reports. Sweep the best score per question in descending order. Include every tied score together at the registered six-decimal precision. A missing candidate always abstains.
- Coverage is answers returned divided by **all** questions. Risk is wrong returns divided by all returns. Count both wrong memories for answerable questions and every return on an empty question. At zero coverage risk is undefined.
- Search **calibration only** for the largest positive coverage with at most one error per ten returns, using exact integer comparisons. Scan every cutoff, even after a miss. If none qualifies, report infeasible. Never select a cutoff on regression or challenge.
- Publish all thresholds with counts and the area under each risk–coverage curve (AURC). For every group, multiply its increase in coverage by the risk after accepting the whole group and sum. If a method cannot reach full coverage, give only the attainable area and coverage limit. Compare the methods over their common attainable range separately, using the same steps clipped to that range and dividing by its width. Lower average risk is better.
