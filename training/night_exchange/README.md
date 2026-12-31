# One week away

A disposable integration test for the offline training team. The film and Studio database stay untouched. The training files remain unchanged. This package contains the new adapter, the test receiver, the preflight plan and reproducible evidence.

## Review branch

The directory to review or port is `training/night_exchange`. The separate branch guard in the root Vercel configuration disables previews for this review branch alone. Leave that guard out of any port. No integration hook is installed.

| Question | Read first | Reproduction |
|---|---|---|
| Does interrupted delivery preserve the seven nights? | [Week proof](RESULTS.md) and [plan](PLAN.md) | `run.py` |
| Do we reject a superseded scene with a visible change? | [Selected control](CONTROL.md) | `control.py` |
| What if day 12 changes while day 15 is running, or a retry changes its story? | [Plan](race/PLAN.md) and [evidence](race/evidence.json) | `race/check.py` |
| How far does one changed hour travel? | [Plan](reach/PLAN.md), [results](reach/RESULTS.md) and [counts](reach/evidence.json) | `reach/measure.py` |

## Reproduce locally

This branch includes the training files from Danroversi1/Studio PR 82 at commit 620269c14924abb4c864fc10556a672c255acab0. Use Python 3.12 with NumPy 2.3.5 and Node 24.24.0. From this directory run the following command with an absolute path to that checkout's training directory and a new output directory.

```sh
python3 run.py .. /tmp/week-proof-results
python3 control.py .. /tmp/week-visible-control
python3 race/check.py ..
python3 reach/measure.py ..
```

No credentials, server, external requests, package installation, database migrations or trainer registration are needed. The runner checks the seven upstream source files against upstream.sha256. It runs the 19 existing tests in two upstream suites. It launches two independent cold builds of the proof and rejects a single byte of difference between their evidence files. A recreated run on a different hardware or math stack should be judged by the internal equality tests before comparing any published digest. The original run used Linux. No Mac hardware has been tested.

## Read the evidence

* PLAN.md contains the criteria fixed before execution. This is an engineering test, outside the sequence of character learning studies.
* evidence-1.json and evidence-2.json are produced by separate processes. Each has original and revised projections. Neither contains a private life. Every packet includes its branch, input, parent and night identifier. Event references are scoped to the packet. Never join on an event label alone.
* Compare checkpoints.corrected with checkpoints.interrupted. They must match through all seven days. An additional original D3 receipt is archived, and an original D4 is preserved only on the local side. These two entries are alternate histories.
* correction_vs_original counts only changes in work state or expectations. The private input note alone does not count. This fixture estimates no behavioural rate.
* history records the initial comparator failure and the fix. verification.json pins runtime versions and checksums. The two runs deliberately tear down private scratch after checking the result.
* receiver.ts is a local SQLite test double with a simple request protocol. exchange.py controls local pending writes, retransmission and recovery. fixture.py is the adapter to the real simulator. week.py drives the failures and independent comparisons.

## Boundaries

A process exits immediately during publication. This exercises loss of process memory on a persistent filesystem. Shared storage failure, disk loss, actual power removal, concurrent writers, production authorization, scheduled jobs, independent clocks, network transport and machine setup remain untested. This harness has one writer and uses a fixture controller to provide a branch token. A deployed service must invalidate the old revision immediately and wait for the mini to bind the actual new parent. It should never require Studio to reconstruct the private lives.

The receiver stores requests and strictly templated accounts. Scenes in this test are deterministic joins of verified sentences. There is no free-form model or proof that arbitrary prose avoids private information. The receiver cannot prove that a consistent but fabricated account is true. That check uses the local native simulation as the independent reference. There is no canon writer in the harness.

## Results included

The primary run and selected additional control both completed and reproduced. The repository includes verification hashes in results/planned and results/observable. The two week commands regenerate the full daily reports outside the repository. The two newer commands print their aggregate evidence on standard output. The extra check in results/observable tests an obsolete scene after a correction with a visible difference. It was selected after seeing the first exercise. See CONTROL.md. See history for the original comparator failure and its fix, and upstream.sha256 for the exact project dependencies. All names and choices in the evidence are from an artificial rehearsal outside canon.
