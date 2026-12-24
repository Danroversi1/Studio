# Can a character remember both accounts of an event?

24 December 2026 · Offline procedural study · Registration before scoring

## Boundaries

Memory delivers ranked references, their text, provenance and possible links. A character may weigh the references later. The score measures which reports reached the reader. It cannot establish what actually happened. All premises and cutoffs are experimental assumptions. No cast history, production reads, hosted inference or external data enter this study.

The public v3 through v5 failures informed the design. This is a new synthetic stress test, with no claim of blind generalisation. The controls are deliberately difficult. Every scene includes disagreement about a nearby event. A system that merely finds disagreement should fail.

## Population and visibility

Use the committed 32 event templates with two anchors each, two support forms and three denial forms per anchor. For every dispute generate a control with the same question and distractor axis. Each of 64 distinct yes/no questions therefore has six disputed and six control worlds. Across 768 worlds, 384 have both sides, 128 only support, 128 only denial and 128 neither. The two support forms are simple past and a paraphrase. Denial uses direct negation, an inverted negative or a report that a claim is false. Each five-report world contains a hedge and opposing reports about the wrong actor, day or object. Control replacements come from another axis. Forms describe the matched design even if that side is absent. Generate unique report sets per question, shuffle order and assign opaque world IDs with seed 61027. Separate the key from ranking. Date references in text refer to the alleged event. Day and beat in the archive locate a statement and its later receipt. A source reference identifies the statement and confers no authority.

Pass each world through the Story Time reader in its own branch. The decision is at day 8 beat 2, revision 16. Inject a report for another reader, a later receipt, one at the decision beat and an archive backfill after the cutoff. Check every expected field and each allowed receipt before text processing. A single discrepancy stops scoring. There are 3,072 prohibited records and 3,840 authorized records. Only pure text features and raw model logits can be reused.

## Methods

Use the pinned v3 local CPU model, parser, question transformation and v4 temperature of 2.65. There is no fitting in v6. Score each authorized statement against its question. NLI provides separate support and denial ranking signals. The same report may be a candidate in both lists.

- Primary **context** arm. For each statement compute alignment A as the v4 mismatch multiplier (0, 0.5 or 1) times 0.4 plus 0.6 times anchor overlap, with the sum inside the multiplier. Overlap uses the fraction of normalized claim anchors in the statement after stopword, negation and query verb removal as implemented in memory.py. Rank on each side by its temperature-scaled signal times (0.15 + 0.85 A). Return the top three with references. Resolve ties by ascending shuffled receipt ID.
- Comparison **plain** arm. Set A to 1 throughout. This removes both alignment effects together.
- For every distinct ordered pair from the two lists, give a soft same-event score equal to the geometric mean of its two alignments to the question. The link cue is that score times the smaller of the two unadjusted directional signals. This heuristic can be wrong and is uncalibrated. Evaluate the highest cue with seven-decimal precision and ID tie breaks. No threshold changes what a reader receives. No answer, dispute label or source reliability enters the delivery.

## Outcomes and advance rule

Report per-side recall at 1 and 3 among worlds containing that side (512 each), and joint recall among the 384 disputes. At a cue of at least 0.50 count a correct link only when the strongest pair cites both exact receipts in the correct direction. Count a wrong pair in a dispute separately. Count any such link in the 384 controls as a false pairing. Include 0.25 and 0.75 for sensitivity only. Report design strata and 95% percentile intervals from 2,000 resamples of whole templates with replacement, seed 608. There are 32 clusters with shared wording across clusters. Intervals describe sensitivity to this template mix only. Examples follow first occurrence in generator order.

All primary floors must hold together on observed proportions. Each side needs 80% at rank one and 95% by rank three. Both sides must appear by rank three in 90% of disputes. Require at least 80% exact links and at most 10% false pairings at 0.50. Visibility errors must be zero. No threshold shopping or switching arms after scoring. Archive the input and key digests, raw text scores, slots, delivery digest and full summaries. A model-free replay must reproduce the saved file byte for byte.

## Belief and independent validation

The separate character calculation is an illustrative, unit-tested mechanism. Supply the reader's explicit reading of each delivered item plus prior trust and independently established provenance. Never derive those judgments from ranks or keys. The stated signed log-odds shifts for commitment and intuition are assumptions. No personality, simulated learning, behavioural accuracy or real-world calibration is inferred here. Future validation needs a separate, previously unexamined decision record with evidence available at the decision time, plus a locked comparison policy and observable outcome.

Keep Claude's 24 families sealed under the [v2 commitment](receipt-recall-v2.addendum.md). This experiment has no loader for them. Even a pass would require a separate schema-only compatibility check and a frozen, single-use memory protocol before reveal. A near miss does not constitute a denial. Never use that file to fit character beliefs.
