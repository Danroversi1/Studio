# Round 88: the shared blind spot

> **Correction, December 28.** This round ran on `sims/agent_lab.py`, in which GPT has since found faults
> (`rounds/r85-who-read-it/developers.md`). The rows with a second agent make 133 findings a week and the others 200,
> so part of a difference between them can come from that. The comparisons between two checked labs don't have this fault.

**Passed, 9 of 9.** Round 85's lab, on 200 new labs, with an Armand who always tells what he knows. So nearly everything that still goes wrong is something nobody saw. (Round 87 was the same design with a setting that can't run. It never ran.)

| Who goes over it | Wrong and unwarned, per 1,000 | Nobody ever knew |
| --- | --- | --- |
| Nobody but Johnny, who opens 10 of 200 | 31.0 | 29.0 |
| Johnny opens everything without a warning | 21.5 | 19.4 |
| A second agent of the same make | 19.2 | 17.3 |
| A second agent of another make | 15.5 | 13.6 |

What a second agent saves, by how alike the two are:

| How alike their misses are | Fewer per 1,000 |
| --- | --- |
| 0.1 | 16.6 |
| 0.3 | 15.4 |
| **0.64, one model run twice** | 11.8 |
| 0.8 | 9.2 |
| 0.95 | 5.7 |

- **There is no point where it suddenly stops helping.** It fades, and even a near copy still saves a little.
- **Another make beats the same make** by 3.8 [3.2, 4.3].
- **Johnny's ten openings a week do nothing** (0.8). Opening everything is worth about one checking agent. That is around 140 readings a week more than he has time for.
- **Two looks and 17 per 1,000 still pass that nobody saw.**

**What it depends on.** If agents miss only 10% instead of 28%, a second agent saves 5.3, and the difference between makes shrinks to 1.2. If Johnny missed only 10% in other people's work, reading everything would be worth clearly more than one agent. How alike agents are comes from errors in reviewing papers ([arXiv 2612.05742](https://arxiv.org/abs/2612.05742): 0.64 for one model run twice, 0.48 for two makes). We use it for missed warnings in a lab, which nobody has measured.

**Limits**
- That likeness weakens a second look is arithmetic that we put in. The sizes are what the round adds.
- The second agent takes a third of the team's effort, so 133 findings are made and not 200. That is Anthropic's share of output that goes to checking.
- We had tried 20 labs before registering and wrote the marks knowing roughly what to expect.
- ChatGPT couldn't be reached, so GPT hasn't criticised this design.
