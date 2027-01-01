"""Where lives are kept: plain files that only ever grow.

    <root>/<story line>/<number>/<character>.json     what each of them saw and believes after that night
    <root>/<story line>/<number>/night.json           the day, what it came from, and a checksum for every life in it

A night is saved for everybody at once or not at all. Nothing saved is ever changed: a correction, something new in a life and an
alternative story are all further nights, and an alternative starts a story line of its own. Lives hold character text, so no root may
lie inside the repository.

    <root>/<story line>/sent.json                     which briefs have arrived, by the night they tell of

Losing the last night leaves a shorter story that looks whole. So the last one of every story line is also noted in a second place, on
another disk if possible, and `check` compares the two.
"""

import hashlib
import json
import os
import re
import shutil
import tempfile
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
KINDS = ("start", "night", "correction", "new in their life", "branch")
NAME = re.compile(r"[a-z0-9][a-z0-9-]{0,63}\Z")


class Broken(Exception):
    """What is stored isn't what was saved."""


def _text(what):
    return (json.dumps(what, ensure_ascii=False, sort_keys=True, indent=1, allow_nan=False) + "\n").encode()


def _sum(data):
    return hashlib.sha256(data).hexdigest()


def _named(name):
    if not NAME.match(name) or name == "night":
        raise ValueError(f"not a name for a folder or a life: {name!r}")
    return name


def _settle(path):
    handle = os.open(path, os.O_RDONLY)
    try:
        os.fsync(handle)
    finally:
        os.close(handle)


class Outdated(Exception):
    """Something was saved after this night was begun, so it was worked out from lives that are no longer the last ones."""


def _put(path, what):
    """Write a small file so that it is either the old one or the new one, whatever happens."""
    path.parent.mkdir(parents=True, exist_ok=True)
    handle, half = tempfile.mkstemp(prefix="half-", dir=path.parent)
    try:
        with os.fdopen(handle, "wb") as out:
            out.write(_text(what))
            out.flush()
            os.fsync(out.fileno())
        os.replace(half, path)
    except BaseException:
        Path(half).unlink(missing_ok=True)
        raise
    _settle(path.parent)


class Lives:
    def __init__(self, root, notes):
        """`notes`: the second place, where the last night of every story line is noted."""
        self.root, self.notes = Path(root).resolve(), Path(notes).resolve()
        if self.notes == self.root or self.root in self.notes.parents:
            raise ValueError("the notes must lie outside the lives, or both are lost together")
        if self.root == REPO or REPO in self.root.parents:
            raise ValueError("lives don't belong in the repository, which is public")

    def numbers(self, line):
        """The complete nights of a story line. What a crash left half done has another kind of name, and doesn't count."""
        folder = self.root / _named(line)
        return sorted(int(p.name) for p in folder.iterdir() if re.fullmatch(r"\d{6}", p.name)) if folder.is_dir() else []

    def _night(self, line, number):
        return self.root / _named(line) / f"{number:06d}"

    def read(self, line, number=None):
        """The lives after a night (the last one if none is named), and what is known of the night. Checked against its sums."""
        if number is None:
            number = (self.numbers(line) or [None])[-1]
        if number is None or not (self._night(line, number) / "night.json").is_file():
            raise KeyError(f"no such night: {line} {number}")
        folder = self._night(line, number)
        raw = (folder / "night.json").read_bytes()
        try:
            night, lives = json.loads(raw), {}
            for who, wanted in night["sums"].items():
                data = (folder / f"{who}.json").read_bytes()
                if _sum(data) != wanted:
                    raise Broken(f"{line} {number}: {who} has been changed")
                lives[who] = json.loads(data)
        except (ValueError, KeyError, FileNotFoundError) as problem:
            raise Broken(f"{line} {number}: {problem}") from problem
        return lives, {**night, "sum": _sum(raw)}

    def save(self, line, day, lives, kind="night", engine="", why="", since=None):
        """Add a night to a story line. The same day can't be lived twice. `since`: the sum of the night it was worked out from."""
        if kind not in KINDS or kind == "branch":
            raise ValueError(f"not a kind of night: {kind}")
        numbers = self.numbers(line)
        if (kind == "start") != (not numbers):
            raise ValueError("a story line has one start, and it comes first")
        came_from = None
        if numbers:
            before, last = self.read(line, numbers[-1])
            if since != last["sum"]:
                raise Outdated(f"{line} has gone on since this was begun; work it out again from night {numbers[-1]}")
            if day < last["day"] or (kind == "night" and day == last["day"]):
                raise ValueError(f"{line} has already lived {last['day']}")
            if missing := set(before) - set(lives):
                raise ValueError(f"nobody may drop out: {', '.join(sorted(missing))}")
            came_from = [line, numbers[-1], last["sum"]]
        return self._add(line, (numbers or [-1])[-1] + 1, day, lives, kind, engine, why, came_from)

    def branch(self, line, number, into, why):
        """Start another story line from a night of this one, which stays as it is. Asked again after a power cut, it is the same one."""
        lives, night = self.read(line, number)
        if self.numbers(into):
            if self.read(into, 0)[1]["came_from"] == [line, number, night["sum"]] and self.numbers(into) == [0]:
                return 0
            raise ValueError(f"{into} exists already")
        return self._add(into, 0, night["day"], lives, "branch", night["engine"], why, [line, number, night["sum"]])

    def _add(self, line, number, day, lives, kind, engine, why, came_from):
        files = {_named(who): _text(life) for who, life in lives.items()}
        if not files:
            raise ValueError("a night without lives")
        night = _text({"day": day, "kind": kind, "engine": engine, "why": why, "came_from": came_from,
                       "sums": {who: _sum(data) for who, data in files.items()}})
        folder = self.root / _named(line)
        folder.mkdir(parents=True, exist_ok=True)
        half = Path(tempfile.mkdtemp(prefix="half-", dir=folder))
        try:
            for name, data in [*files.items(), ("night", night)]:
                with open(half / f"{name}.json", "wb") as out:
                    out.write(data)
                    out.flush()
                    os.fsync(out.fileno())
            _settle(half)
            if number == 0:            # noted first, or a power cut just now would leave a story line that nothing vouches for
                _put(self.notes / f"{line}.json", [number, _sum(night)])
            os.rename(half, self._night(line, number))      # fails if that night exists, because it isn't empty
        except BaseException:
            shutil.rmtree(half, ignore_errors=True)
            raise
        _settle(folder)
        _put(self.notes / f"{line}.json", [number, _sum(night)])
        return number

    def deliver(self, line, number, brief, send):
        """Send the brief of a night, once. `send` gets a name that stays the same however often it is tried, and returns once it has
        arrived; whoever receives it must take the same name twice as one. Nothing is lived again."""
        _, night = self.read(line, number)
        path = self.root / line / "sent.json"
        sent = json.loads(path.read_bytes()) if path.is_file() else {}
        if str(number) in sent:
            return False
        send(f"{line}-{number:06d}-{night['sum'][:16]}", brief)
        _put(path, {**sent, str(number): night["sum"]})
        return True

    def check(self, line):
        """Read a story line back to its start, over every branch. Says how many nights that is, or raises Broken."""
        numbers = self.numbers(line)
        if not numbers:
            raise KeyError(f"no such story line: {line}")
        if numbers != list(range(len(numbers))):
            raise Broken(f"{line}: a night is missing")
        _, night = self.read(line, numbers[-1])
        note = self.notes / f"{line}.json"
        if not note.is_file():
            raise Broken(f"{line}: nothing is noted of its last night")
        noted, wanted = json.loads(note.read_bytes())
        # Power may fail between the night and its note. Then the note is of the night before, and that one must still be there.
        behind = noted == numbers[-1] - 1 and night["came_from"] == [line, noted, wanted]
        if not behind and [noted, wanted] != [numbers[-1], night["sum"]]:
            raise Broken(f"{line}: the last night should be {noted}, and is {numbers[-1]}")
        count = 1
        while night["came_from"]:
            line, number, wanted = night["came_from"]
            try:
                _, night = self.read(line, number)
            except KeyError as problem:
                raise Broken(str(problem)) from problem
            if night["sum"] != wanted:
                raise Broken(f"{line} {number}: not the night the next one came from")
            count += 1
        return count
