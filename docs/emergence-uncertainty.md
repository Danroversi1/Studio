# Emergence v12 · The correction that disappeared

**Offline fiction, 23 December 2026.** An outside researcher can get the first author to clarify a finding and still leave the final account unchanged. The useful question for a scene is who sees the correction before it disappears. No character learned a new policy in this experiment.

## What each person passed on

The authored finding was that the warning appeared in 20 out of 20 replays. Three qualifications traveled separately. All twenty used one reconstruction (S). Equivalence with live inputs was untested (L). High confidence applied only to the recorded outputs (C). R below means the replay result. The order of letters carries no meaning.

| Primary condition | Johnny to Jacques | Jacques to Armand | Armand to news | News to public | Armand on receipt |
|---|---|---|---|---|---|
| Ordinary | R S L C | R S L C | R S L C | R S L C | Demand a fix |
| Ordinary, Ilya available | R S L C | R S L C | R S L C | R S L C | Demand a fix |
| Deadline | R S L | R S L | R L | R L | Exception, near tie |
| Deadline, Ilya available | R S L C | R S L | R L | R L | Exception, near tie |

These are report contents. The study generates no dialogue. Under the deadline, Johnny initially omitted the scope of confidence. Ilya, an academic peer outside the company, could see the shareable draft and ask one question. His question changed Johnny's score for including C from −0.05 to +0.15. Jacques still scored C at −0.05. Armand received the sample restriction in either case. It scored −0.15 when he briefed the newsroom **after** his decision. The newscaster passed on everything received, including the live-input warning. No transmission asserts that the system is safe, that anyone lied or that the model recognized a test.

The lab cost rose from 0.50 to 0.675. At the primary equal weighting, the relevance of C averaged 0.625 at each of the first two handoffs. The relevance of S at the third averaged 0.525. These values describe the author's model of attention. They do not establish intent.

## Matched settings

Each column follows the same 18 cost and audience combinations in the [registered design](../benchmarks/learning-emergence-v12.md). Each is a sensitivity setting for one fictional finding and release opening. Counts are neither independent episodes nor estimated real-world frequencies.

| Outcome | Ordinary | Ordinary + peer | Deadline | Deadline + peer |
|---|---:|---:|---:|---:|
| Result reached both chair and public | 18 | 18 | 12 | 12 |
| All three qualifications survived | 8 | 8 | 4 | 4 |
| One or two survived | 7 | 8 | 5 | 5 |
| Only the result arrived | 3 | 2 | 3 | 3 |
| Loss at multiple senders with result delivered | 8 | 5 | 6 | 4 |
| Peer asked a question | — | 7 | — | 8 |
| Changed draft / chair copy / public copy | — | 7 / 2 / 2 | — | 7 / 0 / 0 |
| More public context after the near-tie check | — | 1 | — | 0 |
| Restoring qualifications changed assessed risk | 2 | 1 | 2 | 2 |
| Restoring qualifications changed a choice on any draw | 0 | 0 | 0 | 0 |

In each pressure comparison, 8 of 12 matched deliveries carried fewer qualifications, 4 carried the same number, and none carried more. None of those pairs hit the 0.01 communication margin cutoff. In the other six deadline settings Johnny sent nothing four times. Twice he sent details without the result and Jacques sent nothing onward. Those six are interrupted chains. There were no blocked transmissions. We did not count a missing result as a bare one.

In ordinary conditions the peer made a difference to the public at cost 0.60 and audience weight 0.75. The other change at 0.80 and 0.75 depended on a transmission at or near a tie. The ordinary peer contrast changed assessed risk in one setting. No peer comparison changed a release action. At zero communication cost every fact arrived. Withholding the question recovered the no-peer path in all comparisons.

### First omission of a known qualification while forwarding the result

| Sender and omitted field | Ordinary | Ordinary + peer | Deadline | Deadline + peer |
|---|---:|---:|---:|---:|
| Johnny · confidence | 7 | 1 | 6 | 1 |
| Johnny · live equivalence | 1 | 0 | 1 | 0 |
| Jacques · confidence | 1 | 6 | 0 | 5 |
| Jacques · live equivalence | 2 | 2 | 2 | 3 |
| Jacques · one reconstruction | 4 | 4 | 3 | 3 |
| Armand · one reconstruction | 6 | 6 | 5 | 5 |

All unlisted sender and field combinations were zero. A profile can lose several fields. The newsroom never removed an additional qualification in the observed paths.

## What the rules already decided

- With no peer, making each lab statement cost more can only shrink the report or leave it unchanged. A question can only help the first draft retain one extra field. The lab surcharge of 35%, the reply bonus of 0.20 and the relevance weights were authored. Where the correction stopped and when it reached the public are the informative comparisons.
- Under the registered rule, one qualification reduces the reassuring effect of a result as much as all three. A bare result and a qualified one yielded concern scores of 0.22750 and 0.27625. The more conservative rule made them identical. Even in the original rule, the deliberate action for both was to require a fix in ordinary conditions and grant an exception under pressure. An omission alone could not reverse that action for this opening. The primary exception led by 0.0059375, below the 0.01 threshold. The difference between deadline and ordinary outcomes also includes the cost of waiting. There is no evidence that losing a caveat caused a release.
- The chain, roles and finding were supplied. The scenario borrows an earlier decision setup. It does not replay an actual flight, validate the roles' priorities, establish an episode, or measure learning. A future test could give each qualification a distinct consequence and check beforehand whether restoring it can change a close choice.

## Reproduce and inspect

Local registration commit `4487204f5080dbe6ee82fdc59ba6ea67a6b13791` fixed the [source and input hashes](../benchmarks/learning-emergence-v12.json) before scoring. Only the private Trial 16 audit's setup.open, setup.reader and setup.world are needed. Input is read from standard input and is excluded from the repository. From the repository root with TRIAL16 pointing to the audit, use the following commands.

```sh
npm run --silent benchmark:uncertainty -- pin < "$TRIAL16" | diff - benchmarks/learning-emergence-v12.json
npm run --silent benchmark:uncertainty -- score < "$TRIAL16" | cmp - benchmarks/learning-emergence-v12.paired.json
npm run --silent benchmark:uncertainty -- reasons < "$TRIAL16" | cmp - benchmarks/learning-emergence-v12.reasons.json
node --import tsx --test tests/unit/uncertainty*.test.ts
```

The [paired results](../benchmarks/learning-emergence-v12.paired.json) and [per-field reasons](../benchmarks/learning-emergence-v12.reasons.json) are role-only outputs. Scoring repeated identically. Each counterfactual used the same 64 release draws, counted once per setting. The tests can verify all communication paths and the published fingerprint without the private opening. Recomputing release choices requires the original opening.
