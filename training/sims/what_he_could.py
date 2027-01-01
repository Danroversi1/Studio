"""Could Armand have prevented the crash? By telling, or only by asking?

The crash in this story is one particular harm: Johnny writes a warning, Jacques asks, Johnny deletes it, and the
finding turns out wrong. Nobody told Armand. Round 69 trained him on every harm, including those he had been warned
of. Here his learned policies, unchanged, meet new stories, and we count that one kind apart ("ours") from the
harms that Armand had been told of and kept to himself ("his").

- "usual", "nothing", "some", "much" and "most" are round 69's: his old ways, and what he learned when a harm
  weighs that much on him.
- "asks" learned nothing. It is one fixed rule: when nobody has warned him and a launch pushes, he has the finding
  checked. He goes ahead on the rest, and he always tells what he knows.
- "asks_always" does so in every week.

The stories, the lab and the invented calendars are round 69's, on seeds nobody has met. "push" fixes the launch
week. The two values fitted to published studies in round 67 are 1.45 and 3.33. Outside canon except how the
line was deleted.
"""

from . import armand_learns
from .armand_learns import PRICES, Armand, Story, pays
from .real_deadlines import PUSHES

LAUNCHING = 1.2
_story = {}


def train(params, seeds, state):
    """Armand's lessons come from round 69. Nothing new is learned."""
    return state


class Asks:
    def __init__(self, always=False):
        self.always = always

    def acts(self, sees):
        return "check" if not sees["told"] and (self.always or sees["push"] > LAUNCHING) else "rely"

    def tells(self, sees):
        return True


def player(arm, state):
    if arm == "usual":
        return None
    if arm.startswith("asks"):
        return Asks(always=arm == "asks_always")
    return Armand(state["armand_learns"][arm]["weights"])


def per(days, happens):
    return 1000.0 * sum(happens(got) for got in days) / max(1, len(days))


def ours(got):
    return got["harm"] and got["took_out"]


def his(got):
    return got["harm"] and got["warned"]


def run(params, seed):
    at = seed, params.get("push") or PUSHES["severe"]
    if _story.get("at") != at:
        _story.update(at=at, story=Story(*at))
    days = _story["story"].lived(player(params["armand"], params["state"]))
    launch, rest = [got for busy, _, got in days if busy], [got for busy, _, got in days if not busy]
    every = launch + rest
    return {
        "ours": per(every, ours),
        "ours_launch": per(launch, ours),
        "ours_rest": per(rest, ours),
        "his": per(every, his),
        "his_launch": per(launch, his),
        "harm": per(every, lambda got: got["harm"]),
        "used": per(every, lambda got: got["used"]) / 10,
        "checked": per(every, lambda got: got["checked"]) / 10,
        "deleted": per(every, lambda got: got["took_out"]),
        "pay": 100 * pays(days, PRICES["much"], armand_learns.LATE),
    }
