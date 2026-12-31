# Emergence v12b · What the reporter can know

**Offline fiction only.** The sequence and the permission rules are assumptions. v12 is preserved as a record of the earlier experiment. Its release outcome cannot support a scene about Flight 608. This version tests a post-crash press response. Nobody decides whether to ship R-17 again.

## What changed

The release is a fixed prior event. Four days later Flight 608 crashes. Six days after the crash, the lab builds one reconstruction. The next day it records a warning on 20 of 20 replays. It has not checked whether the inputs match those on the aircraft. The characters do not learn the cause of the accident. The reporter's interview occurs fourteen days after the crash. The exact internal dates are fictional scaffolding.

Under ordinary conditions in the primary setting the statement itself disclosed the single reconstruction and the input limitation. Under a reporting deadline, the lab published the count and input limitation without the reconstruction count. The reporter spotted the missing count with or without Ilya. His public critique identified a question, never a private answer. Johnny disclosed the single reconstruction only in the version where both the company and investigator had cleared that fact for his interview. With limited clearance the reporter still asked. The count stayed private.

A possible line is “One. We ran it twenty times.” The benchmark transmitted facts and question categories. It did not generate words, prove that anyone was misled or establish what the characters learned. No investigator actually reviewed this scene.

## Results

The primary setting uses cost 0.50, audience weight 0.50 and airtime cost 0.50. Every row below compares Ilya absent and present across the same 18 profiles, with method details cleared for interview. Columns from “Gap” through “Robust gains” concern the reconstruction count only. “Gain” requires the audience to receive extra information thanks to Ilya. The stricter count excludes close calls or loss of a different answer.

| Airtime cost | Lab response | Statements | Gap | Ilya flagged | Asked alone | Asked with Ilya | Gains | Robust gains |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| 0.50 | Ordinary | 18 | 10 | 10 | 7 | 7 | 0 | 0 |
| 0.50 | Deadline | 12 | 8 | 8 | 5 | 5 | 0 | 0 |
| 0.70 | Ordinary | 18 | 10 | 10 | 0 | 7 | 7 | 6 |
| 0.70 | Deadline | 12 | 8 | 8 | 0 | 5 | 5 | 5 |
| 0.90 | Ordinary | 18 | 10 | 10 | 0 | 0 | 0 | 0 |
| 0.90 | Deadline | 12 | 8 | 8 | 0 | 0 | 0 | 0 |

With limited interview clearance, all six rows had exactly the same questions but zero additional answers. At the middle airtime price, the reporter sometimes needed the cue to spend time on that question. At the highest price the cue never sufficed. Nothing else was displaced. Six deadline profiles produced no statement, distinct from an omission or an unanswered question. These comparisons are a sensitivity check on written rules, not independent observations.

The mechanism is explicit. In the primary setting the newsroom's value for asking about the number of reconstructions is 0.55. The cost is 0.50 and the prompt adds 0.20. At cost 0.70 the prompt carries that question over the threshold. The interaction was possible by design. It is not evidence of how reporters actually choose questions. Removing either authority or the researcher's internal delivery blocked publication. Withholding the cue reproduced the independent path.

## Verification

Local registration `cc8eaf05f8906015b41dcf43a978a42beb195b52` preceded scoring. The [protocol](../benchmarks/learning-emergence-v12b.md), [manifest](../benchmarks/learning-emergence-v12b.json) and [scores, primary receipts and permissions](../benchmarks/learning-emergence-v12b.paired.json) are included. No private opening is required.

```sh
node --import tsx --test tests/unit/story-time.test.ts tests/unit/post-crash.test.ts
node --import tsx scripts/post-crash-benchmark.ts pin | cmp - benchmarks/learning-emergence-v12b.json
node --import tsx scripts/post-crash-benchmark.ts score | cmp - benchmarks/learning-emergence-v12b.paired.json
```

The score fingerprint is `528cf3e5a25b6b32f43b31f544d237401e2279d1f9cec203cc591c1ced095834`. The offline benchmark was scored twice with identical bytes. The prior v12 scripts remain unchanged for reproducibility.
