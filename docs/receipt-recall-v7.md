# What can a character safely remember?

24 December 2026 · Offline study for Studio · Fictional test material

**Keep the independent 24 sealed.** V7 can distinguish inspecting two objects from occupying two disjoint rooms at one instant when the reports use familiar forms. Under unfamiliar phrasing, the follow-up missed six of twenty disagreements. A character could appear to have made up their mind when the reader never saw the conflict.

In one missed case Louis inspected a radio mast on Thursday morning. A second report denied that he inspected it at all on Thursday. The denial covers the morning. Reverse the scope and the conclusion changes. An inspection sometime Thursday could coexist with a denial about Thursday morning. The matcher currently compares exact time fields and lacks this directional reasoning.

## Decisions

| Frozen study | Controlled result | Separately written wording | Decision |
| --- | --- | --- | --- |
| [v7](../benchmarks/receipt-recall-v7.md) | 1,335/1,344 exact disputes, 0/1,344 false links. Repetition and rewrite checks failed. | 1/10 disputes, 0/10 false links | Failed |
| [v7b](../benchmarks/receipt-recall-v7b.md) | 960/960 exact disputes, 0/960 false links. All procedural checks passed. | 14/20 disputes, 0/20 false links. Required at least 16/20 disputes. | Failed |

These are different sets. The second writer packet was created without seeing the follow-up matcher. Both packets are synthetic. The first informed the follow-up design. The second measures transfer to its own examples. Neither establishes real-world behaviour. No cast updates, production changes or capability upgrades follow.

## What changed in memory

Compare the reports with the question's actor, action, recipient and time. For a repeatable action, two different positive objects can coexist. An explicit denial must address the same claim. For physical occupancy, the study assumes disjoint rooms at a unique instant in one week and time zone. Other relations default to allowing multiple values. An unlinked report stays available in the archive. Failure to link leaves the question open. The character receives references with their original wording, occurrence and receipt clocks. Belief requires separate reader interpretations.

**Fern regression.** With v6's delivered reports and rankings held fixed, replacing the cue cutoff with the new rule raised exact links from 274/384 to 378/384 and reduced false links from 49/384 to zero. Two reports saying Fern examined different rocks no longer count as a disagreement. These cases were already public. V7 can use their published vocabulary. This is regression evidence only.

## Procedural checks

Brackets are 95% percentile intervals in percent, using 2,000 resamples of all 32 template clusters, seed 708. The questions, archives and rewrites in a template stay together. Degenerate intervals mean every template had the same rate. They carry no guarantee about new language.

| Primary metric | V7 count and interval | V7b count and interval |
| --- | ---: | ---: |
| Support first | 1,783/1,792 [98.49, 100] | 1,280/1,280 [100, 100] |
| Denial first | 1,792/1,792 [100, 100] | 1,280/1,280 [100, 100] |
| Support by third | 1,791/1,792 [99.83, 100] | 1,280/1,280 [100, 100] |
| Denial by third | 1,792/1,792 [100, 100] | 1,280/1,280 [100, 100] |
| Both first | 1,338/1,344 [98.66, 100] | 960/960 [100, 100] |
| Both by third | 1,344/1,344 [100, 100] | 960/960 [100, 100] |
| Exact links | 1,335/1,344 [97.99, 100] | 960/960 [100, 100] |
| False links | 0/1,344 [0, 0] | 0/960 [0, 0] |
| Link unchanged after paraphrase | 1,335/1,344 [97.99, 100] | 960/960 [100, 100] |

The Story Time visibility checks found zero mismatches. For v7, 2,688 base presentations and 1,344 rewrites each had 12 eligible reports and four exclusions. For the v7b crossover the counts were 1,920 and 960. Every presented record was checked against an independent list before parsing. Repeat presentations share text and do not add independent evidence.

**Which rule did the work?** In v7b, requiring explicit polarity recovered 576/960 disputes and lost every exclusive location conflict. Treating every changed value as exclusive recovered 576/960 and generated 128/960 false links. Restricting exclusivity to the licensed location case recovered all 960 with no false links. This isolates the role of the authored relation rule on controlled inputs.

## Shortcut audit

Eight held-out folds split by template. Scores below are balanced accuracy percentages. The inputs omit source IDs, metadata, template numbers and the answer key. The first four views use additive word counts, optionally including adjacent word pairs within a string. The fifth discards word identities altogether.

| Text-only view | V6 retrospective | V7 | V7b |
| --- | ---: | ---: | ---: |
| Question only | 50.00 | 50.00 | 50.00 |
| Reports only | 71.48 | 50.00 | 50.00 |
| Combined words | 71.74 | 50.00 | 50.00 |
| Combined words and word pairs | 71.61 | 50.00 | 50.00 |
| Repetition counts | 91.15 | **52.16** | 50.00 |
| Planted shortcut | 92.84 | 100.00 | 100.00 |

For v7 the repetition interval was **51.23–53.05%**. A signal was present even though every archive was paired with two questions. In v7b the same question is disputed in one assignment and a control in the other, with identical pooled word counts across those assignments. All five clean probes tied on every prediction. That is a consequence of the design. It rules out an advantage on these exact statistics only. A richer text model could detect other shortcuts or reason about the event itself. A positive shortcut test cannot establish that the matcher used the shortcut.

## Belief counterfactuals

Hold prior odds at one, commitment and intuition at zero, with two explicit opposite interpretations and independent origins. A reader assigning A and B reliabilities of 0.80 and 0.75 favours A at 4/7. Swapping reliabilities yields 3/7 and favours B. The flip and fixed-reading wording invariance both held in 1,344/1,344 v7 interventions and 960/960 v7b interventions. Each cluster interval was [100, 100]%. All ten separate controls passed, including shared origins, unavailable trust and a strong prior.

This tests the belief calculation conditional on explicit readings. It uses the complete authorized inventory to isolate that calculation. In the actual upstream matching test, all nine initial wording failures came from one template. The parser read “around” in “put wrapping paper around” as a hedge. V7b normalized that phrase first and retained all 1,344 original links across rewrites in the regression. Source trust and the interpretations were supplied. No character learned these weights.

## Six failures worth studying

In the second diagnostic, 15/20 disputed triples and 7/10 compatible triples parsed completely. None of the ten unresolved triples parsed completely. Silence on the other controls cannot be counted as evidence of a correct interpretation. The six missed disputes are in the [second packet](../benchmarks/receipt-recall-v7b.probe.json), using one-based case numbers.

| Cases | What broke |
| --- | --- |
| 3, 17, 36 | Spoken clock expressions including “a quarter past ten” and “ten to noon” did not resolve correctly. |
| 16 | An indirect denial beginning “It's untrue that” fell outside the grammar. |
| 21 | “At any time” became part of the object instead of qualifying the denial. |
| 26 | A whole-day denial and a morning observation need reasoning about contained intervals. |

The next test should distinguish positive observations within a window from denials covering an entire window. Include the reverse direction and partly overlapping intervals. Track missed parses separately from compatible readings. Use fresh language after freezing the method. Keep Claude's [committed set](../benchmarks/receipt-recall-v2.addendum.md) reserved for a separate, once-only retrieval evaluation with schema-compatible labels. A near miss alone is insufficient to identify a denial.

## Replay

The source of record is the saved [v7 result](../benchmarks/receipt-recall-v7.results.json) and [v7b result](../benchmarks/receipt-recall-v7b.results.json), including every interval and ablation. The [first grade](../benchmarks/receipt-recall-v7.grade.json) and [second grade](../benchmarks/receipt-recall-v7b.grade.json) identify the committed predictions. V7 registration was 841fe66 and predictions were eb4b2ac. V7b registration was 005b08c and predictions were 5133148. Both studies are local to the review package. The synthetic diagnostic packets always put the supporting report first in disputed cases, so they cannot establish robustness to reversing the order.

With the Studio dependencies installed, Python 3.12 and NumPy 2.3.5, run the following from the repository root. No model weights or external services are needed. The v6 comparison uses saved logits.

```sh
set -eo pipefail
for spec in v7/run_pairing v7b/checks
do
  code="scripts/recall-$spec.py"
  base="benchmarks/receipt-recall-${spec%/*}"
  python -m unittest discover -s "${code%/*}" -p 'test_*.py'
  python "$code" pin | cmp - "$base.pin.json"
  python "$code" predict "$base.probe.json" | cmp - "$base.predictions.json"
  python "$code" grade "$base.probe.json" "$base.predictions.json" | cmp - "$base.grade.json"
  python "$code" run | cmp - "$base.results.json"
done
python scripts/review-receipt-v7.py > receipt-recall-v7.html
```
