"""The nightly exchange between Studio and the machine where the characters live, tried out without either.

Studio owns what the director accepted as having happened. The machine owns what the characters lived through. The two may differ.

    a world      what Studio sends for one day: story line, day, the night it follows on, the director's revision, events, and per character
                 what reached them, with the day it happened and the day they learned it
    a night      what the machine saves for that day, all at once: every life, the world it was given, and the account it will send
    an account   what Studio gets: who did what to whom. Nothing anybody kept to themselves

A night that is saved can be sent as often as needed and is always the same. What Studio stored is never read back as something that happened.
"""

import hashlib
import json

from trainloop.lives import Outdated

WORLD, ACCOUNT = "the-world", "the-account"        # kept beside the lives of a night, so that they are saved with them or not at all


class Refused(Exception):
    """Something arrived that doesn't fit. Nothing was changed."""


class Wait(Exception):
    """Something is missing. No night is lived, and none is made up."""


def _text(what):
    return json.dumps(what, ensure_ascii=False, sort_keys=True, allow_nan=False)


def summed(what):
    return hashlib.sha256(_text(what).encode()).hexdigest()


def sealed(world):
    """What Studio does before it sends a world."""
    return {**world, "sum": summed(world)}


def fits(world, line, last):
    """Is this the world that comes next in this story line?"""
    if world is None:
        raise Wait("the day hasn't arrived")
    if summed({k: v for k, v in world.items() if k != "sum"}) != world.get("sum"):
        raise Refused("the world isn't what Studio sealed")
    if world["line"] != line or world["after"] != last["sum"]:
        raise Refused("this world belongs to another version of the story")
    if world["day"] != last["day"] + 1:
        raise Refused(f"day {last['day'] + 1} comes next, not {world['day']}")
    if not world["complete"]:
        raise Wait("the day is not complete")
    seen = {e["id"]: e["witnesses"] for e in world["events"]}
    for who, reached in world["reached"].items():
        for item in reached:
            if item["learned"] != world["day"] or item["happened"] > item["learned"]:
                raise Refused(f"{who} can't have learned {item['id']} then")
            if item["id"] in seen and who not in seen[item["id"]]:
                raise Refused(f"{who} was given something they didn't witness: {item['id']}")


def people(lives):
    return {who: life for who, life in lives.items() if who not in (WORLD, ACCOUNT)}


def night(store, line, world, live, engine):
    """Live one day. `live` gets the lives and the world and returns the new lives and what was done. Returns the number of the night."""
    lives, last = store.read(line)
    given = lives.get(WORLD)
    if world is not None and given is not None and given == world:
        return store.numbers(line)[-1]                                # lived already, before something went wrong
    fits(world, line, last)
    if last["engine"] != engine:
        raise Refused(f"this story line is lived with {last['engine']}; another engine starts a line of its own")
    after, acts = live(people(lives), world)
    account = {"line": line, "day": world["day"], "revision": world["revision"], "world": world["sum"], "engine": engine, "acts": acts}
    return store.save(line, world["day"], {**after, WORLD: world, ACCOUNT: account}, engine=engine, since=last["sum"])


def hand_in(store, line, number, send):
    """Send the account of a night just as it was saved with it."""
    lives, _ = store.read(line, number)
    return store.deliver(line, number, lives[ACCOUNT], send)


def begin(store, line, lives, engine, day=0):
    return store.save(line, day, {**lives, WORLD: None, ACCOUNT: None}, kind="start", engine=engine)


def again_from(store, line, day, into, why):
    """A corrected fact: another story line from the evening before it, and the old one stays as it is."""
    for number in reversed(store.numbers(line)):
        if store.read(line, number)[1]["day"] < day:
            return store.branch(line, number, into, why)
    raise KeyError(f"{line} has no evening before day {day}")


def after_an_edit(edit, last):
    """What a change to a character's profile means for lives that stand at the evening of day `last`. No answer is to begin anew.

    `edit`: {"changes": does it change how the character lives, or only the words, "since": the first day it holds, or None if nobody said}.
    Returns None if the lives simply go on (with the new profile, if it changes anything), or the day from which they are lived again."""
    if not edit["changes"]:
        return None
    if edit["since"] is None:
        raise Wait("since when is it so?")
    return edit["since"] if edit["since"] <= last else None


class Desk:
    """Studio's side, as far as the exchange needs it: it takes accounts, and says which version of the story is the present one."""

    def __init__(self, line):
        self.present, self.revision, self.taken = line, 1, {}

    def receive(self, name, account):
        """The same name with the same contents is taken once. With other contents it is refused."""
        if name in self.taken and self.taken[name] != _text(account):
            raise Refused(f"{name} arrived before with other contents")
        self.taken[name] = _text(account)
        return summed([name, account])

    def corrected(self, into):
        self.present, self.revision = into, self.revision + 1

    def story(self, line=None):
        """The accounts of one version of the story, in order. A night of an older version is kept, and isn't in the present one."""
        found = [json.loads(a) for a in self.taken.values()]
        return sorted((a for a in found if a["line"] == (line or self.present)), key=lambda a: a["day"])


def kept_in(lives, account):
    """The private facts that got out: their ids or their words are in the account."""
    told = _text(account)
    return [f["id"] for life in people(lives).values() for f in life.get("private", []) if f["id"] in told or f["words"] in told]


__all__ = ["Desk", "Outdated", "Refused", "Wait", "after_an_edit", "again_from", "begin", "fits", "hand_in", "kept_in", "night", "people", "sealed", "summed"]
