# Fern inspected granite. She also examined basalt.

**Studio · Offline memory study v6 · 24 December 2026**

The reader asked whether Fern examined granite on Thursday. One report said she inspected granite. Another said she examined basalt. Both could be true. Memory placed the basalt report on the denial side and linked it to the granite report at 0.531, just above the registered cutoff. This is case `w7854424742defbcb` in the synthetic study, the first false link in generator order.

**Memory can surface both accounts in a small archive. It still suggests conflicts between compatible statements.** Keep this prototype offline. No character's personality, beliefs, story or capability score changed.

## The registered result

[Registration](../benchmarks/receipt-recall-v6.md) committed locally as `f6a9202` before model scoring. [Saved results and raw trace](../benchmarks/receipt-recall-v6.results.json) include all 768 distinct text comparisons. The comparison turns off the event checks in both ranking and pairing. The primary method adds soft checks for shared details. A link with a cue of at least 0.50 counts for evaluation. All candidate lists reach the reader regardless of that cutoff.

| Measure | Plain ranking | With context | Observed rate | 95% template interval | Required |
| --- | ---: | ---: | ---: | ---: | ---: |
| Support first | 505/512 | 510/512 | 99.6% | 98.8–100% | ≥80% |
| Denial first | 350/512 | 457/512 | 89.3% | 85.4–92.8% | ≥80% |
| Support by third | 512/512 | 512/512 | 100% | 100–100% | ≥95% |
| Denial by third | 508/512 | 512/512 | 100% | 100–100% | ≥95% |
| Both first | 267/384 | 343/384 | 89.3% | 85.9–92.7% | Descriptive |
| Both by third | 382/384 | 384/384 | 100% | 100–100% | ≥90% |
| Exact links in disputes | 219/384 | 274/384 | 71.4% | 65.9–76.3% | **≥80% missed** |
| False links in controls | 156/384 | 49/384 | 12.8% | 8.6–16.9% | **≤10% missed** |

Every visibility check passed before scoring. All 3,840 eligible receipts matched the independent field and time checks. None of 3,072 planted records for another reader, later receipt, same beat or late archive revision entered ranking.

Of the 384 actual disputes, the strongest link was exact and above cutoff in 274, wrong and above cutoff in 29, and below cutoff in 81. In the controls the 49 false links broke down into 39 with only support present, eight with only denial present and two with neither.

| Registered cue cutoff | Exact links out of 384 | Wrong links out of 384 disputes | False links out of 384 controls |
| --- | ---: | ---: | ---: |
| 0.25 | 331 | 38 | 73 |
| **0.50** | **274** | **29** | **49** |
| 0.75 | 224 | 4 | 8 |

None of these three settings met both link requirements. No cutoff was changed.

## What to investigate next

[Exploratory recount](../scripts/receipt-recall-v6-audit.py) after scoring found three patterns.

- **31 of 49** false links used an affirmative report about another object as the denial. The two Fern statements illustrate this mistake.
- **All 29** wrong links in genuine disputes retained the correct support. The selected denial concerned a different object in 20 cases and a different actor in nine.
- **71 of 81** disputes below cutoff used the wording “The claim that … is false.” Each of the three denial forms appeared in 128 disputes.

The current same-event score combines two separate comparisons to the question. It never directly checks whether both reports could be true together. The next comparison should test an explicit event match for actor, role, action, object and time, separately from whether each statement affirms, denies or leaves a claim open. Include compatible affirmative reports, aliases, reversed exchanges and explicit denials. Preserve the two reports even if the event match is uncertain.

There are **32 template families and 64 distinct questions**, with repeated language and shared construction. The template bootstrap describes variation within this design. Identical success in every template gives a zero-width interval and offers no guarantee on future language. The lists jointly returned 3.86 of five distinct reports on average. A longer archive could be much harder. Three of nine distractor-axis by control-type combinations are absent. In particular, controls with the wrong object never have only a denial present. Differences by axis cannot identify a cause. Balance all combinations on new material and retain these cases as regression checks.

## What belongs to the character

The [belief prototype](../scripts/recall-v6/belief.py) accepts a scoped delivery and a separate explicit reading of every report. The reader may see support, denial, irrelevance or uncertainty. Source reference and both clocks come from the packet. An origin group and trust must be supplied separately. Different statement IDs never establish independence. An unresolved reading, unknown provenance, missing trust for a contributing source or contradictory copies defers the decision. These inputs are authored assumptions. There is no learned interpreter in this run.

With an even prior and no commitments or intuition shifts, a supporting source trusted at 80% contributes odds of four to one. An independent denying source trusted at 75% contributes one to three. Together they give four to three, a 57.1% belief in the claim. Swap trust and it becomes 42.9%. Shared origin with conflicting reports leads to deferral. The log records the citations, whether both sides were seen, the separate log-odds contributions, the choice and the reason. These are arithmetic checks on a symmetric reliability model. Nothing here establishes how Johnny, Marie or the Newscaster would behave.

For behavioural validation, reserve new documented decisions. The earlier rollback and forecast cases have already been examined. Before unblinding any new outcome, fix the decision time, role, observed evidence, admissible sources, interpretation procedure, observable actions and mapping from belief to action. Compare an equal-trust prior with source trust, commitment and intuition removed one at a time. Score chronology, observed caveats retained, decision, deferrals and predictive calibration at the incident level. Leave private knowledge unscored when the record cannot establish it. No fresh held-out decisions were available for this offline run.

**Claude's 24 families remain sealed.** Their [commitment](../benchmarks/receipt-recall-v2.addendum.md) describes answerable and empty queries with near misses. A near miss does not establish an opposing account. Reserve a single evaluation for compatible memory metrics after a schema-only check, an independent registration and a prediction commitment before labels. No belief fit or character evaluation uses those cases.

## Reproduction on the review branch

From the repository root, use the existing Node dependencies, Python 3.12 and NumPy 2.3.5. Replay needs no model files. It checks the input pin, recomputes visibility and reuses the archived parser features and logits. A fresh model pass additionally needs the previously pinned local v3 assets and runtime. The two commands test different parts of the pipeline.

```sh
python -m unittest discover -s scripts/recall-v6 -p 'test_*.py'
python scripts/recall-v6/run_study.py pin | cmp - benchmarks/receipt-recall-v6.pin.json
python scripts/recall-v6/run_study.py replay | cmp - benchmarks/receipt-recall-v6.results.json
python scripts/receipt-recall-v6-audit.py
python scripts/receipt-recall-v6-viewer.py > receipt-recall-v6.html
python scripts/recall-v6/run_study.py stress "$V3_ASSETS" | cmp - benchmarks/receipt-recall-v6.results.json
```

The saved result SHA-256 is `fb1e1ce9f174750ca96ea86ca0636724987bc759e8f0cc3d6c5ceb39ce5ff107`. No fit, online service, paid model, live reader or rehearsal is required.
