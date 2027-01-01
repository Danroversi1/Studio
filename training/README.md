# Training loop

Runs character-learning experiments outside any chat. The loop needs Python 3.11 or later and nothing else: no packages, no keys, no network, no cost. The Studio app does not import it.

```sh
cd training
python3 -m trainloop smoke    r25-carried-trust   # does the simulator run? shows no scores
python3 -m trainloop register r25-carried-trust   # fix the question, seeds, pass marks and code
git add rounds && git commit -m "Register round"  # required before a run
python3 -m trainloop run      r25-carried-trust   # score it, save it, add a line to the log
python3 -m trainloop verify   r25-carried-trust   # rerun from scratch and compare every number
python3 -m trainloop log
python3 -m trainloop scorecard                    # every character, every capability
python3 -m unittest
```

## What it enforces

- **The pass mark comes first.** `run` refuses until the registration is committed, and refuses again if the round or the simulator changed afterwards.
- **One result per round.** Passes and failures both go into `results/log.jsonl`. To try again, start a new round.
- **Paired seeds.** Each seed is a separate training run. Every arm uses the same seeds, and a gate compares arms seed by seed. It passes only if the whole 95% interval clears the mark and enough seeds agree.
- **Rounding is named.** Another processor can round the last digit differently and swap two neighbours in a ranking. `verify` calls that a different result. `python3 -m trainloop.again <round>` says `REPRODUCED EXCEPT FOR ROUNDING` with how many numbers differ and by how much. That needs the same verdicts, at most one number in a thousand off, no score off by more than 0.001, and no average over all lives off by more than a tenth of its standard error. Anything else is a different result.
- **Offline.** Python simulators cannot open a connection. Outside programs start without your environment, so they get no API keys, but their network is not blocked: read one before you register it.

- **Held-out histories stay held out.** A round can train first and save what was learned in `checkpoints/`. The checkpoint lists every history it learned from, including those of the checkpoint it started from. A round that would score any of them is refused.
- **Histories wear out.** A set of scored histories serves three rounds at most. After that, a new round must draw fresh ones, because it was designed around the old results.
- **Every round says what would flip it.** A `sensitivity` block names an assumed number and the values to try. The result reports where the verdict changes. It is registered with the round and never affects the pass mark.
- **Scores need evidence.** `scorecard/ledger.jsonl` only grows. A level above 4 needs a round that passed, and a 10 needs Dan's judgment.

## Two write-ups per round

- `rounds/<round>/developers.md`: what was tested, what happened, what to change. Public. A test checks that it exists.
- A director brief about story opportunities, for Dan. Kept in the project files, never in this repository.

## Round 24

`sims/round24.py` runs the original engine from the ChatGPT rounds. It is private: unpack `Emergence-Round-24-Replay.zip` into `private/round24`, then use the Python and NumPy it was written for.

```sh
uv run --no-project --python 3.12 --with numpy==2.3.5 python -m trainloop verify r24-lineage
```

## The cast's memories

`trainloop/memories.py` reads the 126 authored Flight 608 episodes through their original code. Their text is private: unpack `Emergence-Training-608.zip` and copy its `Cast608` folder to `private/cast608`. A changed file is refused, using the hashes in `lineage/cast608.json`.

```sh
python3 -m trainloop.memories   # rebuild every memory, repeat the recall test, look for leaks; prints totals only
```

`recall("johnny", day, beat, question)` returns only what had reached Johnny by then. Its output is character text, so never save it in this repository.

`lineage/README.md` lists every round since the first, what reproduces and what is missing.

## Adding a round

Copy a folder in `rounds/`, edit `round.json`, and point `simulator` at one of these:

- `{"module": "sims.my_sim", "files": ["sims/my_sim.py"]}`, where the module has `run(params, seed)` and returns named numbers.
- `{"command": ["node", "private/replay.mjs"], "files": ["private/replay.mjs"]}` for any other language. It reads `{"params", "seed"}` as JSON on stdin and prints one JSON object of numbers. List every source file it uses.

This repository is public. Character text, prompts and director files belong in `private/`, which git ignores. A round that uses private files can only be verified where those files exist, so CI cannot rerun it.

To train before scoring, add `"training": {"seeds": [...]}` and give the module a `train(params, seeds, state)` function that returns plain JSON. The result reaches `run` as `params["state"]`. Add `"from": "<earlier round>"` to start from its checkpoint, and list that checkpoint file under `files`.

To test an assumed number, add an entry to `sensitivity`. `set` is merged into the gate's arms with `"VALUE"` replaced by each value in turn, and `values` must include the one the round uses.

```json
{"assumption": "chance that he has changed", "gate": "she-pays", "authored": 0.3,
 "values": [0.1, 0.3, 0.5], "set": {"chance": "VALUE"}}
```

For the round 24 engine, `sims/fresh_years.py` draws new years for the held-out couples: history 2041001 is couple 41001 in its second fresh set. `sims/new_couples.py` makes couples nobody has seen, such as 51000. It also needs `training/private/round12`: its docstring lists the files.

## What a pass means

Only that the registered effect appeared in this simulator. The simulators run on authored assumptions, listed at the top of each file. A pass is not evidence about real couples and does not make anything canon.
