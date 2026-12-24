# What a hunch changes · v13

**As of story day 46 · Branches from 608-B · Offline counterfactuals.** The strongest scene here is Johnny's misplaced confidence. Earlier tests with a similar pattern had been reassuring. In probe 9 he trusted the pattern again. A new discrepancy was waiting for him. Under pressure, the same wrong hunch rose from 0.70 to 0.91 in intensity. Neither number is a probability of being right.

The experiment asks what a character does with a feeling. A feeling cannot authorize a disclosure, establish a fact or teach another person. The three possible decisions are to dismiss the hunch, seek evidence or take a reversible step. These are categories of simulated choices. They do not establish that Johnny shipped anything, Marie called or the reporter went on air.

See the [follow-up audit](v13-audit.md) for the separate pressure controls, reliability curves, receipt history and limits on interpretation. The larger signal comes from two authored stress rules. Johnny’s action and learned trust do not change in this comparison.

## Three scene opportunities

- **Johnny, evaluation 9.** *Experimental assumption.* Familiar split results on repeated independent checks feel safe. The underlying discrepancy is in the authored answer key. A possible scene asks whether he requests another pair of eyes on a result that looks familiar.
- **Marie, commitment 2.** *Experimental assumption.* A conditional answer, a changed time and an interruption. At ordinary stress she lets the feeling pass. Under pressure she checks. This example has no cancellation. How would she ask without sounding like she has already decided?
- **Newscaster, interview 1.** *Experimental assumption.* A number arrives without its scope. At normal stress she dismisses the signal. Under pressure she checks. A missing qualification is later confirmed in this fictional example. In interview 2 the same choice is a false alarm. She has no direct access to the lab.

## Paired results

Each pair uses the same ten authored test situations. The right and wrong counts describe the direction of a hunch, including weak signals the character dismissed. A quiet case is an abstention, not a correct decision. Checks are actions, independent of whether the feeling was right. Error is the mean squared error of the probability estimate across all ten, including abstentions at 0.50.

| Person | Stress | Correct | Wrong | Quiet | Checked | Error | Trust before probes |
|---|---|---:|---:|---:|---:|---:|---:|
| Johnny | Normal | 5 | 2 | 3 | 5 | .21629 | .70 after 6 scored predictions |
| Johnny | High | 7 | 3 | 0 | 5 | .21464 | .70 |
| Marie | Normal | 4 | 2 | 4 | 2 | .18099 | .70 after 3 |
| Marie | High | 6 | 2 | 2 | 3 | .15323 | .70 |
| Newscaster | Normal | 4 | 1 | 5 | 0 | .22080 | .50 after 2 |
| Newscaster | High | 6 | 2 | 2 | 3 | .20543 | .50 |

Pressure produced more signals for all three. The number of wrong signals rose for Johnny and the reporter. It stayed the same for Marie. Overall probability error fell slightly or moderately in these examples. A claim that stress degrades judgment across the board would exceed the result. The reporter checked three times under pressure, twice with a missing qualification and once without.

### Why compare six conditions?

| Condition | Johnny checks / error | Marie checks / error | Newscaster checks / error |
|---|---:|---:|---:|
| Normal | 5 / .21629 | 2 / .18099 | 0 / .22080 |
| High stress | 5 / .21464 | 3 / .15323 | 3 / .20543 |
| Amplification only | 5 / .22834 | 2 / .18067 | 2 / .21777 |
| Broader matching only | 5 / .20439 | 2 / .15712 | 0 / .20986 |
| Trust frozen | 3 / .21280 | 2 / .18499 | 0 / .22080 |
| Feedback withheld | 0 / .25000 | 0 / .25000 | 0 / .25000 |

With no personal feedback there was no signal in any of the 30 situations. This checks an explicit rule. Learning to trust a hunch raised Johnny's checks from three to five at normal stress while slightly worsening probability error. More confidence did not ensure better calibration.

## What was authored

The parent is a registered fictional snapshot. The reporter's earlier public statement and clarification are the only inherited training pair. Her feeling about it is an assumption. The prior histories, outcomes, intervals, tags, costs, stress settings, similarity method and response thresholds are hypothetical. No archived Studio character was trained. There is no automatic extraction from dialogue. Feature tags represent the observer's situation and need an appropriate source before any real use. A correct answer on these examples does not measure a person's real skill.

The [design](../benchmarks/learning-emergence-v13.md), [pin](../benchmarks/learning-emergence-v13.json), source, cases and tests were registered in local commit e716fbd8bc2e516dca63d37658f7d62e59d31e83 before scoring. The [full results](../benchmarks/learning-emergence-v13.paired.json) contain the director traces and all matched probes. The [public chronology exercise](../benchmarks/rollback-case.md) supplied no character labels or behavior rewards. No predictive validation on independent real incidents has been performed.

```sh
node --import tsx scripts/rollback-case.ts | cmp - benchmarks/rollback-case.json
node --import tsx scripts/hunch-benchmark.ts pin | cmp - benchmarks/learning-emergence-v13.json
node --import tsx scripts/hunch-benchmark.ts score | cmp - benchmarks/learning-emergence-v13.paired.json
node --import tsx --test tests/unit/intuition.test.ts tests/unit/hunch-archive.test.ts
```
