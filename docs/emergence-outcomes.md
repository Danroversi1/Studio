# Can an observed consequence outweigh a habit?

**The control gate stopped the experiment.** All 40 decisions with relevant earlier evidence across eight calendars had a lead above the 0.40 cap. No learning arm ran on Emergence. There is no pass rate for v3.

We committed the [rules](../benchmarks/learning-emergence-v3.md), [fingerprint](../benchmarks/learning-emergence-v3.json) and control code in 280a3a6 before running any controls. The [scan](../benchmarks/learning-emergence-v3.control.json) covers the same eight calendars as #56. They yielded four dated histories and three orderings without dates, all from one opening.

| Role | Visible eligible choices | Cold starts | Earlier evidence | Closest supported lead | Below 0.25 | Below 0.40 | Below 0.60 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Initiator | 64 | 16 | 24 | 0.500 | 0 | 0 | 8 |
| Responder | 52 | 12 | 16 | 0.667 | 0 | 0 | 0 |

## Why it stopped

A person's first witnessed move has frequency 1 / (1 + 1). An unused alternative has frequency zero. Repeating the first move twice gives it 2 / 3. If no other move is ever tried, the lead keeps growing. The strongest possible net change across two routes still fits inside the 0.40 total budget. A deterministic policy that only picks its current favorite can therefore preserve a first choice indefinitely.

The control observed 32 named tests and 24 renewed questions. No reciprocal booking was reached. The sample says nothing about how Marie would react to an evening kept or cancelled. That distinction is tested with synthetic characters. A vague answer carries a setback. Mutual concrete plans reserve the following evening without earning credit. Only a later shared attendance event earns positive credit. An explicit cancellation costs credit. Unavailable or incomplete evidence stays unresolved.

**Keep the cap.** Let a new, validated character reading introduce a different tactic. Compare previously tried alternatives when the character has experience of both. A test of whether a learned preference changes a later choice needs to distinguish the new reading from the effect of that earlier lesson.

## Reproduce

Public checks use invented people, meetings and commitments.

```sh
node --import tsx --test tests/unit/outcome-control.test.ts
```

For an authorized offline check, set OPENING to the original private #55 file. No export, provider or database is needed.

```sh
node --import tsx scripts/outcome-fingerprint.ts < "$OPENING" | diff - benchmarks/learning-emergence-v3.json
npm run --silent benchmark:outcomes < "$OPENING"
npm run --silent benchmark:outcomes -- --json < "$OPENING"
```

This command measures coverage only. Exit 0 means the scan completed, including a stop recommendation. Invalid input or an unsupported argument exits 2 without echoing input. The gate has no override. All earlier benchmarks remain separate.
