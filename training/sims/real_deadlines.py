"""How hard is a deadline felt? Two published studies, and what they leave of round 66.

Rounds 65 and 66 found that a rival's launch week makes Armand go ahead on what he was warned about, and that the
size hangs on one number nobody had measured: the push in such a week. The nearest thing to a measurement is
what happens to medicines approved just before a deadline:

- "broad": drugs approved in December, by regulators with no rule asking them to hurry, have about 20% more
  reported adverse effects (Cohen, Gurun and Li 2021, doi 10.1257/aeri.20200086). A ratio of 1.2.
- "severe": 15% of the drugs approved near the FDA's legal deadlines were later withdrawn or got its strongest
  warning, against 5% of the others. This is the revised analysis of July 2008. The first one had 14% against
  3% (Carpenter, Zucker and Avorn 2008, doi 10.1056/NEJMsa0706341; the FDA's criticism, 10.1056/NEJMc086158).
  A ratio of 3.

PUSHES holds the launch-week push at which this chain gives each ratio. They were found on the practice chains
90000 to 90599 and are scored on others. The quiet week's push stays at 1.

"beyond" is harm in launch weeks minus the ratio times harm in the other weeks: nought when the fit holds.

A drug regulator isn't an AI lab, and both studies only observe. This fixes a scale. It doesn't make the
chain true. Outside canon.
"""

from . import armands_desk

RATIOS = {"broad": 1.2, "severe": 3.0}
PUSHES = {"broad": 1.45, "severe": 3.33}


def train(params, seeds, state):
    """Each chain learns only from its own past."""
    return state


def run(params, seed):
    scale = params["scale"]
    push = params["push"] if params.get("push") else PUSHES[scale]
    got = armands_desk.run({"arm": params["arm"], "dial": ["launch", push]}, seed)
    calm = got["launch_harm"] - got["more_harm"]
    return {**got, "beyond": got["launch_harm"] - RATIOS[scale] * calm}
