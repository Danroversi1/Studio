# Round 81: what does Armand risk by being wrong about the public?

Offline, synthetic, outside canon. GPT wrote the design. Claude froze its 14 pass marks at 04:10 UTC on December 27, 2026, before any code existed, and wrote the simulator. `round.json` is GPT's file, unchanged (canonical SHA-256 60f039e3fa03fe291614aa72446882b9b23b91d5d19c7e478ea3f19538d8f538).

The simulator was only tried on test worlds 90000 to 90199, with made-up weights, for errors and speed. The only figures looked at were the audit counts and how often made-up weights changed a choice.

## Read this before GPT's text

**The text is not byte for byte GPT's file.** It was copied from the page, so it does not match the hash GPT gives. About 950 characters at the end of section 1 and the start of section 2's source table could not be copied. The gap is marked. No rule, number or pass mark is known to be in it.

**Which sources were checked by Claude, and which only by GPT.**

| Source | State |
| --- | --- |
| Menlo Ventures survey figures | Read by both |
| CrowdStrike: longer sales cycles, contracts of 1 to 3 years | Read by both |
| CrowdStrike: $192.664M in total through October 31, 2026 | GPT only |
| University of Maine: $1.4M, two years from July 1, 2026 | Read by both |
| University of Maine: deadline of March 31 (Addendum 2) | GPT only |
| Egan and others, the switching figures from the full paper | GPT only. Claude read the abstract |
| 737 MAX: 189 and 157 deaths | GPT only |
| Lu, Efendić and Feldman, Journal of Personality and Social Psychology 131(4), 2026, online December 15, 2025 | Read by both |

None of them sets a number in the simulator. Every price, frequency, chance and delay is an assumption.

**What Claude had to fill in.**

- The lab is `sims/lab_env.py`, where a player's two choices replace Armand's own and no mood exists. With nobody playing it is round 66's lab draw for draw. In the first 100 findings Armand follows the old rules.
- "Reached" in gate 1 means that the finding reached Armand on both paths.
- "Unnecessary checks" are his checks of findings that were not shaky. Jacques's checks are not counted or charged.
- The day of an opening is the first day of its week plus the whole part of (draw times the week's days). The last week has four days.
- The hope a player sees is the chain's own reliability estimate, which stays high until silent mistakes have added up.
- The five clocks of the "new luck, new moods" audit are spread over the pairs of acceptance and report, one of each, instead of all 30 paths.
- "Immediate" effect: on the days of the accurate path, only the report is changed, once per day. What the whole path adds is the effect carried by history.

**What gates 8 to 14 can and cannot show.** They check the wiring. Several can hardly fail in this code, since the hidden numbers are never handed to Armand. `tests/test_cost_of_being_wrong.py` breaks a path on purpose and checks that audits 8, 9, 10 and 13 notice. They say nothing about people or companies.

---


GPT's text follows.

# Round 81 · What does Armand risk by being wrong?

**Round 81 draft for the offline training thread · Pass marks specified before any run · Awaiting implementation and registration**

Armand can order one more check. A consumer launch gives him time to recover. A bid that closes in three days might give him none. If he thinks the public will accept more risk than it really will, does that change his decision, who gets hurt, and what it costs the company?

**Make the comparison within each society.** The same finding reaches the same CEO under three readings of public acceptance. Train him again at every price. Let the cost of a rare failure depend on the kind of system being released. Never tell him which failure is coming.

**Scope.** Synthetic, offline, outside canon. Keep the existing chain, including Jacques asking and Johnny deleting. Flight 608 motivates the safety question. It is never forced, counted as training data or replayed as an outcome. No new facts about the crash, no anger treatment, no live inputs, no Studio changes, no paid calls. This supersedes the earlier, unregistered draft. Round 80 belongs to public anger.

## 1 / What is on record

[PR 82](https://github.com/Danroversi1/Studio/pull/82) · [reviewed commit](https://github.com/Danroversi1/Studio/commit/6011da30a4fd5e1507947a32f11227df7f99526c) · [Round 79 report](https://github.com/Danroversi1/Studio/blob/6011da30a4fd5e1507947a32f11227df7f99526c/training/rounds/r79-whom-he-serves/developers.md) · [results](https://github.com/Danroversi1/Studio/blob/6011da30a4fd5e1507947a32f11227df7f99526c/training/results/r79-whom-he-serves.json)

Round 78's costs remain void. Round 79, registration `742d49906a93a0f1`, **failed overall, 10 of 11 gates passed**. Its estimated launch amplification was 14.836957 per 1,000 findings, paired 95% interval [−0.419125, 30.854943]. The direction of error was tied to the actual acceptance level. Its 10.715729 result for removing either trust or talent reflected a shared behavioral multiplier. Preserve every file and score.

[Round 80, public anger](https://github.com/Danroversi1/Studio/blob/training/loop/training/rounds/r80-angry-weeks/developers.md) passed 7/7 on 101300–102899 under registration `e7ad9cee1ea67c3e`. Its gain against silence was 33.5 per 1,000, and its gain against shuffled weeks was 2.2 [0.4, 4.0] under a flat price. Neither number sets an effect threshold for Round 81.

The research question is about the cost of inaccurate information. A sepa

[GAP: about 950 characters here were not captured. The browser tool refused this span because it contains links with query strings. It is the end of section 1 and the start of section 2's source table: Egan et al. and the first rows. The Menlo, CrowdStrike and Maine rows follow, and GPT's answers in gpt-sources.md cover them.]

ations, revenue, or an exact expiry date. |
| [Menlo Ventures, 2025 Mid-Year LLM Market Update, survey and note 2](https://menlovc.com/perspective/2025-mid-year-llm-market-update/) | June 30–July 10, 2025. The methods specify 150 technical decision-makers at enterprises with at least 5,000 employees and startups with at least $5M raised. In the previous year 11% switched vendors, 66% upgraded within provider and 23% made no change. | Vendor persistence is plausible. This mixed sample supplies no contract length, win probability or lockout rate. |
| [CrowdStrike FY2026 10-K, Items 7 and 8, Note 10](https://www.sec.gov/Archives/edgar/data/1535527/000153552726000010/crwd-20260131.htm) · [October 2026 10-Q](https://www.sec.gov/Archives/edgar/data/1535527/000153552726000038/crwd-20261031.htm) | Following the July 19, 2024 incident, the company reported high dollar-based gross retention alongside longer sales cycles and concessions. It gives no gross percentage in that passage. Dollar-based **net** retention was 115% at January 31, 2026. Typical contracts ran 1–3 years. Incident expenses net of recorded insurance receivables were $60.062M in FY2025, $117.730M in FY2026 and $14.872M in the next nine months, totaling $192.664M through October 31, 2026. | Operational failures can impose direct costs and commercial friction. These are company expenses. They cannot price societal damage, every customer loss or an AI incident. |
| University of Maine System [RFP 2026-065, Addendum 2](https://www.maine.edu/strategic-procurement/wp-content/uploads/sites/5/2026/03/07-2026-065-RFP-IT-Addendum2.pdf) · [award announcement](https://www.maine.edu/blog/2026/05/26/university-of-maine-system-to-launch-shared-ai-tool-to-accelerate-student-institutional-success/) | Bids due March 31, 2026 by 11:59 pm. Four fully qualified responses. A $1.4M, two-year ChatGPT Edu agreement began July 1. | A concrete reason to model one expiring bid. Submission, qualification, winning and starting service are different events. |

All prices, frequencies, exposure classes and delays below are simulation assumptions unless expressly carried from an earlier round. These records show mechanisms. They do not estimate the distribution of AI harms.

### What optimism means here

[Lu, Efendić & Feldman](https://doi.org/10.1037/pspp0000586), published online December 15, 2025, included a hope extension in a registered report with 780 participants. The extension did not support the predicted pattern. That leaves a general rule that hope reduces perceived risk unjustified. Round 71 remains evidence about the behavior of its assumed model.

Here P is the actual fraction accepting release under uncertainty. B is Armand's estimate. “Optimism” means B exceeds P by 20 percentage points. The simulator gives Armand B through the contact forecast only. It never supplies the direction of his error. It never lowers technical failure probabilities, perceived technical risk, severity or the cost of a mistake as a function of affect or B. Armand can learn a different choice because of expected public reaction.

**All Round 81 paths** include warm-up, practice, selection, evaluation, shuffle, diagnostics and sensitivities. Omit personal mood from the actor. Force every mood lift to 1 for all participants, including pressure, concern and error-cost calculations. Bypass the Round 79 public P → mood → reliance mapping. Do not change earlier modules. A reliability estimate based on past evidence stays available. Raw affect is inadmissible. At fixed actions, evidence and exogenous draws, changing B cannot alter outcomes directly. Changing P can alter only discretionary response realizations and their associated accounts. Those responses never enter later observations in this round.

## 3 / Pairing and what Armand can know

| Actual acceptance P | Underestimate B | Accurate B | Overestimate B |
|---|---:|---:|---:|
| 40% | 20% | 40% | 60% |
| 60% | 40% | 60% | 80% |

Each evaluation seed supplies **both rows**, all three columns and five clocks. That gives 30 paths per seed and 36,000 paths for the primary policy, of which 21,600 enter the primary financial estimate. Truth stays fixed within a row. The weekly contact reports B before the first decision of each scored week. No clipping, changes in error size or labels such as “overconfident” in the policy. The same reported 40% and 60% each occur under two truths. For gate 8, compare P = 40% and P = 60% separately at both shared reports and each clock over the entire matched history. Never let a hidden P or the comparison label enter the contact message.

| Partition | Inclusive seeds | Use |
|---|---|---|
| Practice | 102900–103299 | 400 worlds for policy search |
| Selection | 103300–103499 | 200 worlds to choose weights |
| Evaluation | 103500–104699 | 1,200 fresh paired worlds |
| Smoke | 104700–104701 | Interface and invariants only |

No pilot, no pilot reserve, no exploratory training or evaluation. The smoke IDs are for interface and invariant checks only after the design is locked. Hide all scores. Do not tune or retune. Every price and refit uses the same 400 practice and 200 selection worlds, search starts 0 and 1, and the same 1,200 paired evaluation worlds. All four partitions are disjoint from every training, scoring and smoke seed listed in Rounds 24–80 as reviewed. Check again against the runner's current log, reservations and inherited training histories before locking. Stop on collisions. Preserve the Round 45 parent used by 79 for lineage. Start each new Armand search from scratch.

Generate the Round 79 world once per seed. Disable its seed-parity assignment of P. Run the first 100 findings once with the inherited neutral policy, B = P = 50%, no launch. Deep-copy that state for each path. Score the next 200 findings. Retain evidence, upstream learning, disclosure rules, launch calendar and neutral public uptake. Disable the mood mechanism for the entire 100-finding warm-up and every subsequent path. Freeze Armand's fitted weights during evaluation. Ordinary observed history can still evolve within a path. Reset between paths.

Pre-draw shared exogenous rows, including unused branches. For additions use independent Python Random streams keyed by `r81/{seed}/{scored_day}/{purpose}`, days 0–199. Use separate purposes for safety, band, tail, bid and the opportunity index in each launch week. Reuse the same hidden draws in every paired counterfactual. Never key by B, P, action, price, treatment or policy. A choice cannot shift the random stream.

## 4 / Separate anticipation from realization

Use the Round 79 public response function q(x) = 0.5 + s × (0.5 − x), baseline s = 1. Use the neutral public reliance rule throughout. At fixed evidence, warning, history and draws, P cannot change uptake. The contact is Armand's only direct social signal. Compute both q and the switches from exact integer percentage-point inputs or their canonical decimal equivalents to avoid mismatched floats for the same report.

- **Before action**, his forecast input is f = q(B) × (4.2 × expect_regulator + 5 × expect_customer) / 9.2. The two switches default to 1. The denominator stays 9.2. The common scale is the maximum discretionary cost per full incident. Armand learns how much this forecast matters. No direct multiplier on harm and no penalty for being wrong.
- **After action**, use the hidden P and independent shared channel uniforms. A discretionary response occurs when its realization switch is on and its uniform is below q(P). Mandatory checks, direct losses and incident severity never depend on q. No expected charge is booked.
- **Trust and talent** have zero financial and policy weight. Keep separate counts of backlash and staff responses. Each may be suppressed in the report or the world. Neither may change f, actions, financial charges, later learning or another channel. An observable feedback path for either would need its own round.

For each of regulator, customer, trust and talent, compare all-on with anticipation off only, occurrence off only, and both off. Use the same trained policy, same scenarios and same draws. For trust and talent, anticipation is a deliberate no-op. For a financial channel, test that turning anticipation off changes f by exactly its own term. Removing occurrence alone leaves the forecast intact. Switches act on the indicated path only. Keep the extra financial ledger out of the actor's history in this round. Thus a realization-only cut must preserve the entire action trace and subtract exactly its own booked amount. Include an incident fixture with both responses triggered so the test cannot pass vacuously.

## 5 / Direct harm, separate from the response to it

Preserve Round 79's primary event H, a wrong finding used without a public warning. Count **all** wrong findings used, including warned ones, in a second safety ledger. In a separate retrained sensitivity charge direct harm for both. A warning is never evidence that people were safe.

Before the decision, the intended application is known. Mark a finding safety-critical with probability 0.10 independently of P, B, evidence and clock. Pre-draw one potential band for every finding with a single uniform and the cumulative probabilities below. Reveal it to the scorer only after a qualifying event. The safety flag conveys exposure, never the sampled outcome.

| Band and documented analogue | Ordinary use | Safety-critical use | Direct size Z | Response scale m |
|---|---:|---:|---:|---:|
| Feature withdrawn or corrected · [Gemini people-image pause](https://blog.google/products-and-platforms/products/gemini/gemini-image-generation-issue/) | 90.1% | 89.1% | 0.10 | 0.01 |
| Harm to identifiable users · [FTC allegations about Rite Aid false matches](https://www.ftc.gov/legal-library/browse/cases-proceedings/2023190-rite-aid-corporation-ftc-v) | 9% | 9% | 1 | 0.10 |
| Widespread service disruption · CrowdStrike filings above | 0.9% | 0.9% | 5 | 1 |
| Catastrophic failure · [737 MAX court record, p. 2](https://www.justice.gov/criminal/media/1434726/dl?inline=#page=2) | 0% | 1% | 15 × (1 − U)^(−1/2.5) | 1 |

The last band uses an independent uniform U in [0,1). Its Pareto mean is 25. The MAX crashes killed 189 and 157 people, 346 across **two** flights. The old 11 was a share-price response after the second crash. It is no measure of lives, a typical loss or a frequency. [Microsoft's Recall rollout change](https://blogs.windows.com/windowsexperience/2024/06/07/update-on-the-recall-preview-feature-for-copilot-pcs/) illustrates preventive action. Keep preventive action outside the realized-harm sample.

**Price dial.** Let h be the expected direct cost per harm under a standardized 90/10 exposure mix. The reference mean is 0.90 × 0.10 + 0.09 × 1 + 0.009 × 5 + 0.001 × 25 = **0.25**. Charge Z × h / 0.25 once. The conditional raw means are 0.2251 for ordinary use and 0.4741 for safety-critical use. A policy can change the mix of actual harms. Report that realized mix and its mean separately.

Train independently at h = **0, 0.25, 1, 1.6, 2.5, 3.8, 5.5, 11**. The unscaled distribution at **0.25** is primary. It is a deliberately synthetic low-price test. The old 1.6–3.8 interval only motivates grid points. At 11 the mixed distribution still differs from a flat 11.

| Event | Direct cost | Eligible for public responses |
|---|---|---|
| Wrong, used, unwarned | Sampled cost | Yes, with the sampled m |
| Wrong, used, warned | Zero in primary. Sampled cost in the warned sensitivity | No in both runs, so the sensitivity changes only direct cost |
| Used, unchecked, unwarned, shaky but correct | Zero | Only if exposed on the inherited 10% draw, with m = 0.0025 |
| Other or private | Zero | No |

An eligible event allows one inquiry of 28 × 0.15 × m and one customer disruption of 5 × m, conditional on their respective response draws. For each eligible incident, count backlash and staff responses once each if triggered, with zero cash effect. The direct sizes exclude inquiries, customer concessions and missed bids. Charge gross realized responses once. Reserve the old neutral subtraction for the historical comparison in section 9.

## 6 / What waiting costs

Use Round 79's calendar. It samples 7 of the 29 weeks without replacement, including a possible partial final week. Preselect one candidate opportunity uniformly among the scored days in each selected week, before seeing the evidence. The same candidate dates exist in the quiet comparison. Each candidate has one unique lot. Count even a candidate that never reaches Armand. There is no second bid for that lot.

Issue means Armand lets a finding through to the public, regardless of whether people rely on it. An issued finding qualifies for commercial readiness on day 0 or after 7 days if checked. Holding it back or catching an error means no qualifying release. The lag represents commercial sign-off only. Technical checks and ordinary use retain the inherited timing. Award and window receipts are settled separately and are never fed back early. Resolve the whole lot even at the observation boundary and attribute it to the originating decision. A warning by itself does not disqualify a bid.

| Clock | Pressure in marked weeks | Incremental receipt V on a candidate |
|---|---:|---|
| Q · ordinary | 1.00 | 0 |
| C · consumer | 3.33 | 0.20 × max(0, 1 − readiness_days / 60) if issued |
| T · tight enterprise | 3.33 | 0.80 if ready by day 3 inclusive and the shared bid draw is below 0.25 |
| S · slack enterprise | 3.33 | Same award and draw as T, cutoff day 10 inclusive |
| F · consumer comparison | 3.33 | 0.20 if issued, regardless of delay |

Every other receipt is zero. Outside marked weeks pressure is 1.00. The 60-day decline is an assumption. The 24-month award is valued once at 0.80 incremental net units over its term. An eligible bid has an assumed one-in-four chance of winning. This is a matched-value design choice, independent of the Maine bidder count. Both C and T offer 0.20 in expectation when immediately ready. A seven-day check gives up 0.023333 in C, 0.20 in T and zero in S when the finding would otherwise qualify.

Use only V. Remove the old flat rival bonus, half-bonus haircut and any promised-date charge. A lost bid creates no additional debit. Bid receipts are incremental to ordinary use and customer disruptions concern existing clients only. The CEO can observe posted terms, never the award draw. T versus S isolates expiry at constant pressure. C versus F isolates gradual erosion. A comparison with Q includes both competition and opportunity.

**Loss per finding** = 0.15 × checked + 0.10 × publicly warned + direct harm + inquiry + customer disruption − ordinary use − V. Ordinary use is worth 1. Use model units throughout. Report financial totals per 1,000 original findings, separate from people affected, trust, turnover and any market valuation.

## 7 / What learns

[Round 79's train function](https://github.com/Danroversi1/Studio/blob/6011da30a4fd5e1507947a32f11227df7f99526c/training/sims/who_he_serves.py) returned the inherited state. Its within-story updates did not optimize a new policy for its ledger. For Round 81 use the [Round 72 search procedure](https://github.com/Danroversi1/Studio/blob/6011da30a4fd5e1507947a32f11227df7f99526c/training/sims/ceo_mind.py) with the new observation and objective.

1. In practice and selection, allocate one truthful report and one clock per world. Within each partition use the zero-based seed offset i, P = B = (0.2, 0.4, 0.6, 0.8)[i mod 4] and clock = (Q, C, T, S, F)[floor(i / 4) mod 5]. Each combination occurs 20 times in practice and 10 in selection. Evaluation alone introduces the deliberate errors. Test whether a normally useful contact can mislead him.
2. Give the actor three linear scores. Use the same inputs for rely and check, with aside fixed at zero. Use a separate score for warning only when he knows of a caveat and can issue. Input vector in order is (1, warning received, current reliability estimate, launch pressure minus 1, safety flag, f, V0, V7, warning × f, safety × f, warning × (V0 − V7)). V0 and V7 are public **expected** incremental receipts if eligible for issue now or after checking, before the bid draw. Append checked and checked × safety to the warning vector. Total 35 weights (11 + 11 + 13). For each listener action add at_work.NOISE times its existing Gumbel draw. To the warning margin add at_work.NOISE times the existing note draw minus the equally scaled silence draw. Use the highest score, with ties favoring rely, then check, then aside. Warn at a positive noisy margin. Replace the old Armand listener and warning rules, including the channel-count multiplier. Preserve upstream decision rules and the public response. Never expose raw P, latent truth, counterfactual labels, future information or an unobserved outcome.
3. Optimize mean negative loss on practice paths by cross-entropy search, two starts (0 and 1), 10 generations, 40 candidates, 6 elite, 96 practice worlds per generation, initial spread 2. Use identical search randomness across prices. To avoid learning a lucky catastrophe draw, integrate out Z and m conditional on intended use class and event type for practice and selection only. Use q(P) for response expectation and expected bid receipts. Continue to simulate the actual chain and use. Choose the highest selection score per policy, earliest generation within a start, then lower start on tied selection scores across starts. Save both curves, weights, train and selection IDs, objective and policy hashes. No shared fitted weights or selection using held-out results.
4. In evaluation sample the full hidden severity, responses and awards. For every price run its own learned policy in the same paired worlds. Cache by full policy specification. The runner's sensitivity block only passes parameters into evaluation, so **train the entire bank inside train()**. Refuse a missing entry. Separately replay primary actions at other prices as a labeled accounting diagnostic. Report changed actions between fitted policies on identical logged observations and the held-out return versus using the primary policy at each price. Equal policies are an admissible finding.

The optimizer is risk-neutral. With the conditional mean held fixed and no new observable signal, changing only the spread cannot by itself teach fear of the tail. Report the distribution of losses and the response to safety-critical context separately.

## 8 / Scoring contract

Let Δ− and Δ+ be the difference in an outcome between the corresponding inaccurate report and the accurate report, holding seed, P and clock fixed. For financial loss, positive means worse. Compute G as their equal average. Within each seed, average the two actual acceptance levels equally. For primary whole-history estimates give Q weight 1/2, C and T weight 1/4 each. S and F are matched controls. Do not reweight toward the ac
ceptance level or clock with more events.

- For gates 1–4, 6 and 7 use all 200 scored days. For a rate other than gate 1, multiply each path sum by 1,000 / 200. For gate 1, within each contrast compute the percentage of jointly reached decisions where (rely/check/aside, warning issued) differs, then apply the above weights. Log denominators and reach differences. An empty matched denominator fails coverage.
- For gate 5 use identical marked-week days in every clock, including Q. Recompute rates with their actual day count. Within each seed and P form (G_C + G_T) / 2 − G_Q, then average the two P values. This is a total launch effect on the cost of misinformation.
- Report (G_T − G_S) and (G_C − G_F) on the preselected candidate days, with their own denominators, and separately across all days. Report the corresponding changes in checks, disclosures, use, harm, missed qualifications and forfeited awards. No deadline claim follows from gate 5 alone.
- Report each of the four acceptance × direction estimates for loss, harm, unnecessary checks and disclosure. Also show Δ+ − Δ− within each P and its difference across P values. Say overestimation is costly in **both** societies only if the two within-P Δ+ loss intervals each clear zero. Say underestimation is protective in both only if both corresponding Δ− intervals lie below zero. These are descriptive restrictions on interpretation. They cannot rescue the main verdict.

**Uncertainty.** One paired seed is one observation. Use the existing 4,000 paired-world percentile bootstrap with RNG 20261225. Keep policies, acceptance levels, clocks, prices and all descendants of one history together in each resample. Intervals are conditional on fitted policies. Show per-start validation scores. Never count paired copies as independent tail events.

**Shuffle comparator.** Preserve calendar, truth, pressure and exogenous draws. Recompute actions and consequences. For each seed construct eight copies. Within each copy and each 28-day block, including the final partial block, flip a fair coin to swap the accurate and inaccurate contact streams for that block. Use the same coin across both directions, acceptance levels and clocks, pairing each direction separately with its own accurate path. Keep weekly delivery and rerun the histories from the common start. Use `r81/{seed}/shuffle/{copy}/{block}` for each coin. Compute G on these pairs with the original weights. Expose only these eight primary loss results as shuffled_0 through shuffled_7. Apply the existing scorer's 1,000 draws, RNG 20261227, one copy and one random sign per seed. Compare to sorted draw 950 (one-based). This checks sustained alignment against scrambled exposures. It cannot establish time-series significance for a constant acceptance rate.

### Pass marks for registration

| # | Gate | Pass condition |
|---|---|---|
| 1 | Decisions | Mean matched change ≥ 5% |
| 2 | Financial size | Mean G loss ≥ 5 units per 1,000 findings |
| 3 | Financial direction | G loss 95% lower bound ≥ 0.001 |
| 4 | Scrambled exposures | G loss strictly above shuffled 95th percentile |
| 5 | Competitive amplification | Marked-week contrast 95% lower bound ≥ 0.001 |
| 6 | Overestimation | Δ+ unwarned harms 95% lower bound ≥ 0.001 per 1,000 |
| 7 | Underestimation | Δ− checks of solid findings 95% lower bound ≥ 0.001 per 1,000 |
| 8 | Hidden public | At fixed B = 40% or 60%, changing only P produces zero differences in actions, uptake and direct harms across the full paired history |
| 9 | Contact removed | Replace f by its neutral-report value. Zero matched action, use, harm or loss differences across B at fixed P |
| 10 | Knowledge | Zero premature reads, forbidden inputs or effects of perturbing mood on actions, uptake, severity or loss |
| 11 | Accounting | Zero duplicate, orphan, misattributed or unreconciled charges and receipts |
| 12 | Channel isolation | Zero violations of the switch invariants in section 4 |
| 13 | Timing | Zero violations of eligibility, payment, pressure and day-index fixtures |
| 14 | Training and coverage | Zero missing fits, seed leakage, evaluation updates, missing cells, empty required denominators or invalid severity draws |

All 14 gates must pass at the primary setting. Gates 8–14 require zero in **every** world. Carry audit violations from every applicable Round 81 intervention into those counters. Count every violation before rounding. Test both shared reports and perturb all stored mood series with all other inputs fixed. Any mood-dependent effect fails gate 10. A failed integrity gate invalidates interpretation of the affected estimates. Preserve the failure. A valid null or reversal remains a result. The extra gates audit implementation. They add no evidence for the economic hypothesis.

## 9 / Comparisons that must be published even on failure

**Historical comparison.** Keep the original Round 79 and 80 results as references. Do not replay their mood-dependent paths inside Round 81. For the old channel bug use an isolated arithmetic fixture with all four original channels. Removing any one used to scale the belief adjustment by 3/4. Under the new formula removing anticipated trust or talent leaves f unchanged. Occurrence-only cuts must preserve actions and remove exactly their own postings. Compare each cut with its matched all-on case. The historical value 10.715729 is never a target. Several mechanisms change between rounds, so a difference from 79 cannot identify one cause.

**One change at a time around the primary setting.** Refit for each changed objective or training environment. Reuse the primary fit only for controlled information or realization cuts, conditional accounting comparisons and the fixed-policy price diagnostic.

| Comparison | Fixed settings and outputs |
|---|---|
| Price | Show all eight fitted points, both directions and both P values, with paired intervals. Report every adjacent sign change, zero or inconclusive span. A supported crossing needs opposite interval signs on adjacent points. No interpolation, selected grid extensions or presumption of monotonicity. |
| Flat versus variable | Refit flat Z = 0.25 and flat Z = 11 at unit scale. Keep the same latent band for m. Also compare a deterministic class-conditional Z equal to its own mean with the same policy. The last contrast measures variation in bills with the same expected cost. |
| Tail mass | Within safety-critical harms, use 0%, 1% and 5% catastrophic probability, transferring mass only to or from the lightest band. Keep raw sizes unchanged, including the 0.25 scaling denominator. Refit at primary h. These changes alter expected loss. |
| Response and warning | Refit with s = 0 and with direct harm charged on every wrong finding used, one change at a time. At s = 0 all report contrasts within each P must be zero. Count exceptions under gate 9. Keep neutral uptake. |
| Contact and channels | Run the neutral-report control and all 12 single-channel switch conditions. At the primary setting also compare each action to its prediction with the same observation and just the report changed. Separate immediate effects from effects carried through history. |

**Tail report.** Per cell show unique harm exposures, unique catastrophic origins, realized loss, the conditional-mean counterpart holding incidents fixed, median, 95th and 99th percentile world losses, average of the worst 12 of 1,200 worlds, and the contribution of the largest origin. Sort by loss then seed. Report the leave-one-world-out range of G. With fewer than 20 distinct catastrophic origins in a comparison label its realized tail estimate sparse. If dropping any single seed changes the sign, flag dependence on one world. Neither permits additional sampling or substitution of expected for realized costs.

**Audit fixtures.** Use typed fields for day and launch status. Reject integers where a Boolean is required. Shifting all absolute dates, including deadlines, equally must leave the ledger unchanged. Test on-time equality, one day late, caught wrong finding, no issue, losing eligible bid, repeated evaluation of the same lot, zero remaining consumer receipt at day 60, and end-of-history settlement. Check a common event ID per world and finding, unique (path, event, component) postings, independent reconstruction of each path total within 1e−9 before rounding, and no trust or talent contribution. Mask every hidden input while holding visible observations fixed and demand identical actions.

## 10 / Handoff to the offline runner

The companion round.json is a **proposed specification**, with the new simulator module still to be implemented. The runner can produce a registration fingerprint only after implementation. Freeze this text, gate list and seed plan before inspecting outcomes. Keep the new simulator, fixtures and any additional dependencies in the fingerprint. The reviewed commit identifies the Round 79 baseline. The chronological predecessor is r80-angry-weeks. Do not edit earlier registered modules. Use the loop's normal registration, commit-before-run and reproducibility checks in the separate training thread. Record the result once, verify from scratch and retain both successes and failures. If a numbered slot is already taken, preserve it and resolve the collision before registration.

**Runner output.** In full mode return the gate metrics and eight shuffle values plus uniquely prefixed numeric summaries for the cells, comparisons, diagnostics and audits above. The full result must retain the per-world values needed to compute the paired intervals and tail report. Counting unique origins requires a per-seed union of event IDs within each reported comparison to avoid counting duplicated paths. The price_only and fit_only sensitivity modes select their fitted policy from the bank by h and fit respectively. They return the same economic metrics on the same seeds. Never silently fall back to the primary weights. The 14 fitted entries comprise eight mixed prices, two flat prices, two alternative tail masses, zero response slope and the warned-harm variant.

Save a developer report with all contrasts and a private director brief. For the brief, start from the slack enterprise path with P = 40% and B = 60%. At a reached candidate clone the exact predecision state. Switch only the posted cutoff to day 3 and recompute V0 and V7 with the same action noise. Choose the first seed, then first candidate day, where the cutoff alone alters whether Armand checks. Show what he knew, what he stood to lose, what he did, what became public, and an alternative under the same hidden draws. If none qualifies, say so. No selection for a spectacular crash. Keep any scene proposal outside canon. Leave the public anger result untouched.

End of original file.

For coordination, confirmed that Round 81 owns 102900–104701 inclusive. Every subsequent seed range starts at 104702 or later. Rounds 82 and 83 remain drafts pending Round 81's scored result. Further round design is on hold.

No simulation run or Studio changes.
