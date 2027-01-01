"""Round 78 again, with its ledger mended. Who does Armand think he is serving?

Round 78 (who_he_serves.py) handed round 77's account the number of the day where it expects "a rival is launching this
week". So a rival's launch was worth 0.2% times the day's number, every day, and its costs mean nothing. What Armand
chose, the harms and the checks were not touched by it. Here the account gets what it asks for. Nothing else changes:
the people, the design, the sizes and the pass marks are round 78's, and the worlds are new. Outside canon.
"""

from .ceo_mind import CRASH, PROMISE, RIVAL, value
from .launch_weeks import WEEK
from .responsibility import WAIT
from .who_he_serves import (  # noqa: F401
    BLOCK,
    CHANNELS,
    World,
    changed,
    live,
    society,
    train,
)


def account(world, days, params, only=None):
    """Losses per 1,000 findings, in percent of the company's value, and what isn't money."""
    days = [day for day in days if only is None or only[day[0]]]
    if not days:
        return dict.fromkeys(("loss", "ledger", *CHANNELS, "harm", "needless", "checked", "used", "twice"), 0.0)
    charges, per = society(world, days, params, world.accepts), 1000.0 / len(days)
    out = {channel: per * sum(amount for _, name, amount in charges if name == channel) for channel in CHANNELS}
    ledger = [(busy, None, got) for _, busy, got in days]
    out["ledger"] = -1000.0 * value(ledger, PROMISE if params.get("promised") else RIVAL, CRASH)
    out["loss"] = out["ledger"] + out["regulator"] + out["customer"]
    out["twice"] = float(len(charges) - len({(day, name) for day, name, _ in charges}))
    for part in ("harm", "needless", "checked", "used"):
        out[part] = per * sum(got[part] for _, _, got in days)
    return out


def run(params, seed):
    world = World(seed)
    right, wrong = world.accepts, 1 - world.accepts
    stories, inboxes = {}, {}
    for name, launches, told in (("A", False, right), ("B", False, wrong), ("C", True, right), ("D", True, wrong)):
        stories[name], inboxes[name] = live(world, launches, lambda week, told=told: told, params)
    whole = {name: account(world, days, params) for name, days in stories.items()}
    weeks = {name: account(world, days, params, world.launches) for name, days in stories.items()}
    out = {f"{name}_{part}": whole[name][part] for name in stories
           for part in ("loss", "harm", "checked", "needless", "used")}

    def gap(accounts, part):
        return (accounts["B"][part] - accounts["A"][part] + accounts["D"][part] - accounts["C"][part]) / 2

    counts = [changed(stories["A"], stories["B"]), changed(stories["C"], stories["D"])]
    out["changed"] = 100.0 * sum(c for _, c in counts) / max(1, sum(m for m, _ in counts))
    for part in ("loss", "ledger", *CHANNELS):
        out[f"cost_{part}"] = gap(whole, part)
    out["amplified"] = (weeks["D"]["loss"] - weeks["C"]["loss"]) - (weeks["B"]["loss"] - weeks["A"]["loss"])
    # Each group is half of the worlds. Doubled, so that the mean over all worlds is the group's own mean.
    for group, here in (("over", right < 0.5), ("under", right > 0.5)):
        for part in ("loss", "harm", "needless"):
            out[f"{group}_{part}"] = 2 * gap(whole, part) if here else 0.0
    out["twice"] = sum(got["twice"] for got in whole.values())
    if params.get("light"):
        return out

    out["leaks"] = float(sum(got["heard"] != [said for when, said in inboxes[name] if when <= day][-1]
                             for name, days in stories.items() for day, _, got in days))
    hidden = 0
    for name, launches, told in (("A", False, right), ("C", True, right)):
        other, _ = live(world, launches, lambda week, told=told: told, params, accepts=wrong)
        first = next((a[0] for a, b in zip(stories[name], other, strict=True)
                      if a[2]["public"] != b[2]["public"]), None)
        hidden += changed(stories[name], other, first)[1]
    out["hidden_changes"] = float(hidden)
    deaf = [live(world, launches, lambda week, told=told: told, params, deaf=True)[0]
            for launches in (False, True) for told in (right, wrong)]
    out["deaf_changes"] = float(sum(a[2][key] != b[2][key] for one, other in (deaf[:2], deaf[2:])
                                    for a, b in zip(one, other, strict=True) for key in ("armand", "used", "harm")))
    for i, months in enumerate(world.shuffles):
        lived = {}
        for name, launches, swap in (("A", False, False), ("B", False, True), ("C", True, False), ("D", True, True)):
            tells = [wrong if months[week * WEEK // BLOCK] == swap else right for week in range(-(-WAIT // WEEK))]
            days, _ = live(world, launches, tells.__getitem__, params)
            lived[name] = account(world, days, params)
        out[f"shuffled_{i}"] = gap(lived, "loss")
    return out
