# Training loop

Runs character-learning experiments outside any chat. It needs Python 3.11 or later and nothing else: no packages, no keys, no network, no cost. The Studio app does not import it.

```sh
cd training
python3 -m trainloop smoke    r25-carried-trust   # does the simulator run? shows no scores
python3 -m trainloop register r25-carried-trust   # fix the question, seeds, pass marks and code
git add rounds && git commit -m "Register round"  # required before a run
python3 -m trainloop run      r25-carried-trust   # score it, save it, add a line to the log
python3 -m trainloop verify   r25-carried-trust   # rerun from scratch and compare every number
python3 -m trainloop log
python3 -m unittest
```

## What it enforces

- **The pass mark comes first.** `run` refuses until the registration is committed, and refuses again if the round or the simulator changed afterwards.
- **One result per round.** Passes and failures both go into `results/log.jsonl`. To try again, start a new round.
- **Paired seeds.** Each seed is a separate training run. Every arm uses the same seeds, and a gate compares arms seed by seed. It passes only if the whole 95% interval clears the mark and enough seeds agree.
- **Offline.** Python simulators cannot open a connection. Outside programs start without your environment, so they get no API keys, but their network is not blocked: read one before you register it.

## Adding a round

Copy a folder in `rounds/`, edit `round.json`, and point `simulator` at one of these:

- `{"module": "sims.my_sim", "files": ["sims/my_sim.py"]}`, where the module has `run(params, seed)` and returns named numbers.
- `{"command": ["node", "private/replay.mjs"], "files": ["private/replay.mjs"]}` for any other language. It reads `{"params", "seed"}` as JSON on stdin and prints one JSON object of numbers. List every source file it uses.

This repository is public. Character text, prompts and director files belong in `private/`, which git ignores. A round that uses private files can only be verified where those files exist, so CI cannot rerun it.

## What a pass means

Only that the registered effect appeared in this simulator. The simulators run on authored assumptions, listed at the top of each file. A pass is not evidence about real couples and does not make anything canon.
