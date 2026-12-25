"""Run one simulator for one arm and seed. No network, no credentials."""

import importlib
import json
import math
import os
import socket
import subprocess

from .spec import ROOT, RoundError

DIGITS = 6


def _no_network(*args, **kwargs):
    raise RoundError("The training loop is offline. Paid or online calls are not available here.")


def _clean(metrics):
    if not isinstance(metrics, dict) or not metrics:
        raise RoundError("The simulator returned no metrics")
    out = {}
    for key, value in metrics.items():
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
            raise RoundError(f"Metric {key!r} is not a finite number: {value!r}")
        out[str(key)] = round(float(value), DIGITS)
    return out


def run_one(job):
    simulator, arm, params, seed = job
    if "module" in simulator:
        saved = socket.socket.connect, socket.create_connection
        socket.socket.connect = socket.create_connection = _no_network
        try:
            metrics = importlib.import_module(simulator["module"]).run(params, seed)
        finally:
            socket.socket.connect, socket.create_connection = saved
    else:
        # Any language: JSON {"params", "seed"} on stdin, one JSON object of numbers on stdout.
        # The child gets no inherited environment, so no API key reaches it. The network
        # itself is not blocked here, so read an outside simulator before registering it.
        done = subprocess.run(
            simulator["command"], cwd=ROOT, text=True, capture_output=True,
            input=json.dumps({"params": params, "seed": seed}),
            env={"PATH": os.environ.get("PATH", "")},
            timeout=simulator.get("timeout_seconds", 600),
        )
        if done.returncode:
            raise RoundError(f"Simulator failed for {arm}, seed {seed}: {done.stderr[-500:]}")
        metrics = json.loads(done.stdout)
    return arm, seed, _clean(metrics)
