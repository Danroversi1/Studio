import json
import os
import shutil
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from trainloop.lives import REPO, Broken, Lives


def pair(saw):
    return {"johnny": {"saw": saw}, "marie": {"saw": saw}}


class LivesAreKept(unittest.TestCase):
    def setUp(self):
        self.root = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.root, True)
        self.lives = Lives(self.root / "worlds")
        self.lives.save("main", "2027-01-01", pair([]), "start", "v1")
        self.lives.save("main", "2027-01-02", pair([1]))
        self.lives.save("main", "2027-01-03", pair([1, 2]))

    def test_comes_back_as_it_was(self):
        self.assertEqual(self.lives.read("main")[0], pair([1, 2]))
        self.assertEqual(self.lives.read("main", 1)[0], pair([1]))
        self.assertEqual(self.lives.check("main"), 3)

    def test_no_day_twice_and_nobody_drops_out(self):
        for day in ("2027-01-03", "2027-01-01"):
            with self.assertRaises(ValueError):
                self.lives.save("main", day, pair([9]))
        with self.assertRaises(ValueError):
            self.lives.save("main", "2027-01-04", {"johnny": {}})
        self.assertEqual(self.lives.numbers("main"), [0, 1, 2])

    def test_a_correction_adds_and_erases_nothing(self):
        self.lives.save("main", "2027-01-03", pair([1, 3]), "correction", why="she was never there")
        self.assertEqual(self.lives.read("main")[0], pair([1, 3]))
        self.assertEqual(self.lives.read("main", 2)[0], pair([1, 2]))

    def test_another_story_leaves_the_first_alone(self):
        self.lives.branch("main", 1, "he-tells-her", "what if he tells her")
        self.lives.save("he-tells-her", "2027-01-03", pair([1, 7]))
        self.assertEqual(self.lives.read("main")[0], pair([1, 2]))
        self.assertEqual(self.lives.check("he-tells-her"), 4)
        with self.assertRaises(ValueError):
            self.lives.branch("main", 1, "he-tells-her", "again")

    def test_a_crash_halfway_leaves_the_last_night(self):
        with mock.patch("trainloop.lives.os.rename", side_effect=OSError("power")), self.assertRaises(OSError):
            self.lives.save("main", "2027-01-04", pair([1, 2, 3]))
        (self.root / "worlds/main/half-left").mkdir()        # as if nothing could be cleared away
        self.assertEqual(self.lives.read("main")[0], pair([1, 2]))
        self.assertEqual(self.lives.save("main", "2027-01-04", pair([1, 2, 3])), 3)

    def test_two_at_once_cannot_write_the_same_night(self):
        with mock.patch.object(self.lives, "numbers", return_value=[0, 1]), self.assertRaises(OSError):
            self.lives.save("main", "2027-01-03", pair([8]))
        self.assertEqual(self.lives.read("main")[0], pair([1, 2]))

    def test_notices_a_change_and_a_loss(self):
        path = self.root / "worlds/main/000001/marie.json"
        path.write_text(json.dumps({"saw": [5]}))
        with self.assertRaises(Broken):
            self.lives.check("main")
        shutil.rmtree(path.parent)
        with self.assertRaises(Broken):
            self.lives.check("main")

    def test_a_backup_goes_on_alike(self):
        shutil.copytree(self.root / "worlds", self.root / "backup")
        copy = Lives(self.root / "backup")
        for each in (self.lives, copy):
            each.save("main", "2027-01-04", pair([4]))
        self.assertEqual(copy.read("main"), self.lives.read("main"))
        self.assertEqual(copy.check("main"), 4)

    def test_stays_out_of_the_repository_and_inside_its_folder(self):
        with self.assertRaises(ValueError):
            Lives(REPO / "lives")
        for name in ("../out", "night", "A b", ""):
            with self.assertRaises(ValueError):
                self.lives.save(name, "2027-01-01", pair([]), "start")
        with self.assertRaises(ValueError):
            self.lives.save("other", "2027-01-01", {os.pardir: {}}, "start")


if __name__ == "__main__":
    unittest.main()
