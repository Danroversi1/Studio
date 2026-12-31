# Intuition review for Dan and Claude

Story day 46. Experimental branches from the frozen fictional 608-B parent. No changes to canon or the original v13 registration.

The [analysis plan](../benchmarks/v13-review-plan.md) was recorded after seeing v13. The comparison holding trust fixed across all 16 subsets was added as a further diagnostic after the initial deletion test. The [scene sources](../benchmarks/v13-review/moments.json) all use the existing assumption class. No director-facing inference is promoted to a learned trait.

## Interpretation

Johnny 9 matches four prior reassuring cases, including one with exactly the same coded observations. With stress at 85 and both stress effects disabled, all 30 examples reproduce the low-stress outputs. Johnny's wrong signal is 0.703448. Amplification alone gives 0.879310, widening alone 0.727869, together 0.909836. The higher intensity is authored. The false reassurance is calculated from hand-selected histories and an authored reversal. Matching two additional reassuring episodes can make a signal stronger under a fixed rule. That result cannot establish expertise as its cause.

Omitting the exact training example also changes which cases rank highest and changes trust to 0.666667. Compare the fixed-trust field for each subset to remove the change in trust. With eligible pairs drawn only from 608-B, resolved counts are 0, 0 and 1. The inherited reporter pair still needs authored tags. No signal is possible with fewer than two matches. This test says nothing about the contents of other rehearsal histories. No live rehearsal was read into this study.

[Bilalić, McLeod and Gobet](https://pubmed.ncbi.nlm.nih.gov/18565505/) examined a familiar solution interfering with finding another. v13 has no competing search paths or observations of attention. [Kahneman and Klein](https://pubmed.ncbi.nlm.nih.gov/19739881/) discuss predictable environments and opportunities to learn. Neither paper identifies what happened to a fictional researcher. A stronger test would keep the counterevidence visible and measure whether familiar cues suppress investigation, using previously observed rehearsal outcomes. Pre-register the split before inspecting those outcomes. A case with too little prior feedback should remain quiet.

## Reading the numbers

The [complete analysis](../benchmarks/v13-review/analysis.json) includes all six original settings, every prior resolution and the day 47 alternatives. Each probability is the six-decimal value returned by the frozen estimator. The audit averages squared errors before rounding the mean. The original summary rounds intermediate losses so the fifth decimal may differ. For a quiet case the forecast is 0.5. Precision divides true alarms by all alarms. Sensitivity divides true alarms by all adverse cases. False-alarm rate divides false alarms by all favorable cases. In-sample prevalence is a descriptive reference. Alarm and check rates are shown separately. The original forecast table includes abstentions and the new curves count repeated impressions, so individual points can reflect very few distinct scenarios.

The extra 256 seeds per person hide a fraction of feedback in paired comparisons. A seed changes which receipts reached the character, including receipts that affect how later experience is scored. It never changes outcomes. Per-seed values and omitted feedback IDs are in seedSensitivity. The two stress levels share masks. No point is a population estimate. The day 47 meter is an unscored read after a single hypothetical outcome. Trust on day 46 never incorporates its own outcome.

## Limits on the historical comparison

The [public packets](../benchmarks/v13-review/cases.json) contain dated links, their scope and manual annotations. The [results](../benchmarks/v13-review/case-scores.json) report the publication order, the publisher, explicitly repeated qualifiers and the action. Unknown internal decision times and individual receipts stay null. The three user-named outcomes were known. Only the additional example withheld the target from the scorer. The selector knew the answer, and following an announced intention is a weak test. This exercise cannot establish human behavioral fidelity. A future blind evaluation needs a larger reserved set and a separate adjudicator for qualifier retention.

The local commit 145049b records hashes of the input and unopened target as originally received. The included separate-input and separate-target omit transient search references, so they reproduce the decision but have different byte hashes. The original hash cannot be independently reproduced from these exports. The dated publications can be checked directly. None of these observations was used to tune the character model.

## Offline checks

In a Studio checkout with dependencies already installed, run the following from the repository root. No service credentials, database or model are required.

```sh
node --import tsx scripts/hunch-benchmark.ts pin | cmp - benchmarks/learning-emergence-v13.json
node --import tsx scripts/hunch-benchmark.ts score | cmp - benchmarks/learning-emergence-v13.paired.json
node --import tsx scripts/hunch-audit.ts | cmp - benchmarks/v13-review/analysis.json
node scripts/score-public-cases.mjs | cmp - benchmarks/v13-review/case-scores.json
node --import tsx --test tests/unit/intuition.test.ts tests/unit/hunch-archive.test.ts tests/unit/hunch-audit.test.ts
npm run typecheck
```
