"""One made-up week, lived by the six of round 142's program, once with nothing going wrong and once with seven things going wrong."""

import json
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import numpy as np

from sims import six_leads as z
from trainloop import exchange as x
from trainloop import lives as lives_file
from trainloop.lives import Lives

WHO = z.LEADS
N = {**z.OURS, "cast": "leads", "stretches": 2, "teachers": 10}
ENGINE = "six-leads-1"


class Six:
    """The program of round 142, one day at a time, for one world of six, with every life in a part of its own."""

    def __init__(self):
        self.w, state, minds, self.people = z.ready([114300], N, 1)
        self.first = state["day"]
        self.start = self.apart(state, minds, {who: [] for who in WHO})

    def apart(self, state, minds, private):
        parts = {k: v for k, v in state.items() if k != "day"} | {"b": minds[0], "s": minds[1]}
        return {who: {"private": private[who], "parts": {k: v[0, i].tolist() for k, v in parts.items()}} for i, who in enumerate(WHO)}

    def live(self, lives, world):
        day = self.first + world["day"] - 1
        parts = {k: np.array([lives[who]["parts"][k] for who in WHO])[None] for k in lives[WHO[0]]["parts"]}
        minds = parts.pop("b"), parts.pop("s")
        w = {**self.w, "free": self.w["free"].copy()}
        for e in world["events"]:
            w["free"][0, WHO.index(e["who"]), day] = 0               # the only thing a director's event does here: somebody has no hour
        for who, ready in world.get("ready", {}).items():               # from the profiles: how ready somebody is to help
            w["is"] = w["is"].copy()
            w["is"][0, WHO.index(who), :, 0] += ready
        out = z.live(w, N, {"day": day, **parts}, minds, ["learning"] * 6, day + 1, self.people, new_until=self.first + 7)
        private = {who: lives[who]["private"] + [r for r in world["reached"].get(who, []) if r["private"]] for who in WHO}
        reach = z.ties("leads")[0]
        acts = [{"who": WHO[i], "asks": WHO[reach[i, k]], "answer": ("no", "yes", "no time")[got]} for _, _, i, k, _, got in out["answers"]]
        return self.apart(out["state"], out["minds"], private), acts


SECRET = {"id": "marie-1", "words": "she has written a letter she doesn't mention", "happened": 1, "learned": 2, "private": True}


class Week(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.six = Six()

    def setUp(self):
        self.folder = tempfile.TemporaryDirectory()
        self.addCleanup(self.folder.cleanup)

    def place(self, name):
        store = Lives(Path(self.folder.name) / name / "lives", Path(self.folder.name) / name / "notes")
        x.begin(store, "week", self.six.start, ENGINE)
        return store, x.Desk("week")

    def world(self, store, desk, day, line="week", johnny_busy_on_3=True, **other):
        """Johnny has no hour on day 3 (that is what Dan corrects later), Marie learns something private on day 2, day 6 is quiet."""
        events = [{"id": "e3", "who": "johnny", "day": 3, "witnesses": ["johnny"]}] if day == 3 and johnny_busy_on_3 else []
        world = {"line": line, "day": day, "after": store.read(line)[1]["sum"], "revision": desk.revision, "complete": True, "events": events,
                 "reached": {"marie": [SECRET]} if day == 2 else {}}
        return x.sealed({**world, **other})

    def plain(self, name, johnny_busy_on_3=True):
        store, desk = self.place(name)
        for day in range(1, 8):
            number = x.night(store, "week", self.world(store, desk, day, johnny_busy_on_3=johnny_busy_on_3), self.six.live, ENGINE)
            x.hand_in(store, "week", number, desk.receive)
        return store, desk

    def lives(self, store, line, day):
        for number in store.numbers(line):
            lives, night = store.read(line, number)
            if night["day"] == day:
                return x.people(lives)
        raise KeyError(day)

    def test_a_week_with_seven_failures(self):
        good, good_desk = self.plain("good")
        right, right_desk = self.plain("right", johnny_busy_on_3=False)
        store, desk = self.place("bad")

        def one(day, line="week", send=desk.receive, **more):
            number = x.night(store, line, self.world(store, desk, day, line, **more), self.six.live, ENGINE)
            return number, x.hand_in(store, line, number, send)

        one(1)

        def arrives_but_nobody_hears(name, account):                 # 1: the acknowledgement is lost; 2: a private fact is about
            desk.receive(name, account)
            raise ConnectionError

        world = self.world(store, desk, 2)
        number = x.night(store, "week", world, self.six.live, ENGINE)
        with self.assertRaises(ConnectionError):
            x.hand_in(store, "week", number, arrives_but_nobody_hears)
        self.assertTrue(x.hand_in(store, "week", number, desk.receive))
        self.assertEqual(len(desk.taken), 2)

        world = self.world(store, desk, 3)                           # 3: power fails after the night is saved and before it is sent
        number = x.night(store, "week", world, self.six.live, ENGINE)

        def never(*_):
            raise AssertionError("the day was lived twice")
        self.assertEqual(x.night(store, "week", world, never, ENGINE), number)
        x.hand_in(store, "week", number, desk.receive)

        number, _ = one(4)                                           # 4: the same account arrives twice, and then a changed one
        name = list(desk.taken)[-1]
        account = json.loads(desk.taken[name])
        receipt = desk.receive(name, account)
        self.assertEqual(receipt, desk.receive(name, account))
        with self.assertRaises(x.Refused):
            desk.receive(name, {**account, "acts": []})
        self.assertFalse(x.hand_in(store, "week", number, desk.receive))

        old = self.world(store, desk, 5)                             # 5: Dan corrects day 3 while the machine is away with day 5
        desk.corrected("week-2")
        number = x.night(store, "week", old, self.six.live, ENGINE)
        x.hand_in(store, "week", number, desk.receive)
        self.assertEqual(desk.story(), [])                           # a good night, and not one of the corrected story
        x.again_from(store, "week", 3, "week-2", "Johnny had time on day 3")
        with self.assertRaises(x.Refused):
            x.night(store, "week-2", old, self.six.live, ENGINE)
        for day in (3, 4, 5):
            one(day, "week-2", johnny_busy_on_3=False)

        one(6, "week-2")                                             # 6: a quiet day is lived
        with self.assertRaises(x.Wait):                              # 7: day 7 hasn't come, then comes half, then whole
            x.night(store, "week-2", None, self.six.live, ENGINE)
        with self.assertRaises(x.Wait):
            x.night(store, "week-2", self.world(store, desk, 7, "week-2", complete=False), self.six.live, ENGINE)
        with self.assertRaises(x.Refused):
            x.night(store, "week-2", self.world(store, desk, 8, "week-2"), self.six.live, ENGINE)
        self.assertEqual(store.read("week-2")[1]["day"], 6)
        one(7, "week-2")

        for day in range(1, 6):                                      # the old story is the one nothing happened to
            self.assertEqual(self.lives(store, "week", day), self.lives(good, "week", day), day)
        for day in range(3, 8):                                      # and the corrected one is as if it had been right from the start
            self.assertEqual(self.lives(store, "week-2", day), self.lives(right, "week", day), day)
        self.assertNotEqual(self.lives(good, "week", 7), self.lives(right, "week", 7))
        self.assertEqual([a["acts"] for a in desk.story()], [a["acts"] for a in right_desk.story()][2:])
        self.assertEqual(len(good_desk.story()), 7)
        for line, count in (("week", 6), ("week-2", 9)):
            self.assertEqual(store.check(line), count)
            for number in store.numbers(line):
                lives, _ = store.read(line, number)
                self.assertEqual(x.kept_in(lives, lives["the-account"]), [])
        self.assertEqual(self.lives(store, "week-2", 7)["marie"]["private"], [SECRET])
        self.assertFalse(any("private" in a or SECRET["id"] in a for a in desk.taken.values()))

    def test_what_doesnt_fit_is_refused_and_changes_nothing(self):
        store, desk = self.place("fits")
        world = self.world(store, desk, 1)
        leak = {**SECRET, "id": "e1", "learned": 1, "happened": 1}
        event = [{"id": "e1", "who": "johnny", "day": 1, "witnesses": ["johnny"]}]
        for bad in ({**world, "day": 2}, self.world(store, desk, 1, after="0" * 64), self.world(store, desk, 1, events=event, reached={"marie": [leak]}),
                    self.world(store, desk, 1, reached={"marie": [{**SECRET, "happened": 9, "learned": 1}]})):
            with self.assertRaises(x.Refused):
                x.night(store, "week", bad, self.six.live, ENGINE)
        with self.assertRaises(x.Refused):
            x.night(store, "week", world, self.six.live, "six-leads-2")
        self.assertEqual(store.numbers("week"), [0])

    def test_a_power_cut_while_a_new_version_begins(self):
        store, desk = self.place("cut")
        x.night(store, "week", self.world(store, desk, 1), self.six.live, ENGINE)
        rename = lives_file.os.rename

        def cut(*_):
            raise KeyboardInterrupt

        with mock.patch.object(lives_file.os, "rename", cut), self.assertRaises(KeyboardInterrupt):        # before it is there
            x.again_from(store, "week", 1, "week-2", "a correction")
        self.assertEqual(store.numbers("week-2"), [])

        def there_then_cut(half, whole):                                                                    # just after
            rename(half, whole)
            raise KeyboardInterrupt

        with mock.patch.object(lives_file.os, "rename", there_then_cut), self.assertRaises(KeyboardInterrupt):
            x.again_from(store, "week", 1, "week-2", "a correction")
        self.assertEqual(store.check("week-2"), 2)
        self.assertEqual(x.again_from(store, "week", 1, "week-2", "a correction"), 0)
        x.night(store, "week-2", self.world(store, desk, 1, "week-2"), self.six.live, ENGINE)
        with self.assertRaises(ValueError):
            x.again_from(store, "week", 1, "week-2", "another correction")

    def test_no_edit_of_a_profile_wipes_what_somebody_learned(self):
        good, _ = self.plain("good")

        def week(name, edit, ready):
            """Dan edits Marie's profile on the evening of day 4."""
            store, desk = self.place(name)
            for day in range(1, 5):
                x.night(store, "week", self.world(store, desk, day), self.six.live, ENGINE)
            again, line, day = x.after_an_edit(edit, 4), "week", 5
            if again:
                desk.corrected("week-2")
                x.again_from(store, "week", again, "week-2", "Marie's profile")
                line, day = "week-2", again
            for d in range(day, 8):
                x.night(store, line, self.world(store, desk, d, line, ready={"marie": ready}), self.six.live, ENGINE)
            store.check(line)
            return store, line

        words, line = week("words", {"changes": False, "since": None}, 0.0)                    # other words: nothing changes at all
        self.assertEqual(line, "week")
        self.assertEqual(self.lives(words, line, 7), self.lives(good, "week", 7))

        today, line = week("today", {"changes": True, "since": 5}, 3.0)                        # from tomorrow on she is readier
        self.assertEqual(line, "week")
        before = self.lives(good, "week", 4)
        self.assertEqual(self.lives(today, line, 4), before)
        self.assertTrue(any(before[who]["parts"]["b"] != self.six.start[who]["parts"]["b"] for who in WHO))            # there was something to lose
        moved = []
        for day in range(5, 8):
            after = self.lives(today, line, day)
            told = {(a["who"], a["asks"]) for a in today.read(line, day)[0]["the-account"]["acts"] if a["answer"] != "no time"}
            for i, who in enumerate(WHO):
                for k, other in enumerate(z.ties("leads")[0][i]):
                    if other >= 0 and (who, WHO[other]) not in told:                           # nobody told them anything new: they hold what they held
                        self.assertEqual(after[who]["parts"]["b"][k], before[who]["parts"]["b"][k])
                        moved.append(who)
            before = after
        self.assertTrue(moved)
        self.assertEqual(before["marie"]["private"], [SECRET])

        always, line = week("always", {"changes": True, "since": 3}, 3.0)                      # it was so since day 3: those days are lived again
        self.assertEqual(line, "week-2")
        for day in (1, 2, 3, 4):
            self.assertEqual(self.lives(always, "week", day), self.lives(good, "week", day))
        self.assertEqual(self.lives(always, line, 7)["marie"]["private"], [SECRET])
        with self.assertRaises(x.Wait):                                                        # nobody said since when: nothing is guessed
            x.after_an_edit({"changes": True, "since": None}, 4)

    def test_a_private_fact_in_an_account_is_found(self):
        lives = {"marie": {"private": [SECRET]}}
        self.assertEqual(x.kept_in(lives, {"acts": [{"who": "marie", "says": SECRET["words"]}]}), ["marie-1"])


if __name__ == "__main__":
    unittest.main()
