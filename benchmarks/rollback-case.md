# Public record calibration · GPT-4o, April 2025

As of May 2, 2025 · branch public-record · retrospective reconstruction

## Question

On the dates attached to these three public records, which facts could a reader have obtained from this collection? Does the engine keep later retrospective details out of earlier decisions? This is an engineering check against a known case. It cannot estimate predictive accuracy on new cases.

| Public source | Date on record | Information included |
|---|---|---|
| [OpenAI model release notes](https://help.openai.com/en/articles/9624314-model-release-notes) | April 25 | An update was announced. Use only this entry, excluding later entries and links. |
| [OpenAI rollback notice](https://openai.com/index/sycophancy-in-gpt-4o/) | April 29 | OpenAI reported reversing the update because of excessive agreement. |
| [OpenAI retrospective](https://openai.com/index/expanding-on-sycophancy/) | May 2 | Earlier rollout, monitoring, concern, mitigation and reversal dates. The assessment also described favorable tests and limits of those tests. |

These are first-party accounts. The help page is mutable. Exact historical copies, first public mention anywhere on the web and independent confirmation are unavailable here. A later link added to an old entry cannot backdate its contents.

## Time and access rules

- Day 0 is April 24. All cutoffs are at the end of a calendar day. No within-day ordering is asserted.
- The occurrence date of a dated event differs from the publication date of the account reporting it. Statements about an undated prelaunch process use May 2 as the day of the retrospective statement itself. Exact prelaunch dates and individual access are unknown.
- A single synthetic reader represents publication in these selected sources. Availability cannot establish who actually read a document. The case contains no individual receipts, private communications, or disclosure grants.
- This local fixture is a December 23, 2026 archive batch. Midnight UTC is only a date encoding. We have no contemporaneous 2025 archived copies. At a strict archive cutoff in May 2025 the fixture yields no evidence. Reconstructed 2025 public snapshots explicitly use the later batch and the dates on the records.
- For the first two source dates, compare the public availability of every fact against the separate expected labels. Repeat for every other day through May 2. Check the recorded day and publication day of each fact. Check whether the selected qualifications about testing survive in the May 2 projection. These checks measure reproduction of manual annotations, not a learned judgment or an independent audit.

## Decision comparison

At the April 25 cutoff, predict the status in the next selected public update announcement. An evidence-only reader abstains in the absence of a confirmed next action. A persistence baseline assumes the last published status will continue. Evaluate both on the April 29 announcement. Keep abstentions separate from errors. Neither method sees the later record when forming its answer. The target and sources were known during design. No individual character, internal decision date or simulated motive is inferred.

## Reproduce locally

From the Studio project root with its dependencies installed, run

```sh
node --import tsx scripts/rollback-case.ts | cmp - benchmarks/rollback-case.json
node --import tsx --test tests/unit/rollback-case.test.ts
```

The output contains public source summaries and day-by-day IDs only. The benchmark requires no network, live simulation, provider or credentials.
