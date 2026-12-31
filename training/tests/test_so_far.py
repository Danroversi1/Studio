"""Story So Far says nothing that didn't happen."""

import copy
import unittest

import numpy as np

from sims import six_leads as z
from trainloop import so_far

NAMES = ["Johnny", "Marie", "Ilya", "Armand", "Jacques", "Newscaster"]


def lived(w, out, cast, one, first):
    """The answers and endings of one life of round 142's program, for the story."""
    reach = z.ties(cast)[0]
    a = out["answers"][out["answers"][:, 1] == one]
    asked = [(d - first, i, reach[i, k], ("no", "yes", "busy")[got]) for d, _, i, k, _, got in a]
    size, ends, before = z.PLACES, [], None
    for day, seen in enumerate(out["seen"]):
        k = seen[one, :, :size].astype(int)
        if before is not None:
            ends += [(day, i, out["ended"][one, i, p, before[i, p]]) for i, p in zip(*np.nonzero(k > before), strict=True)]
        before = k
    return asked, ends


class SoFar(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        n = {**z.OURS, "cast": "leads", "stretches": 2, "teachers": 10}
        w, *start = z.ready(range(114200, 114206), n, 1)
        out = z.season(w, n, start, ["learning"] * 6, changed=z.notes)
        cls.log = so_far.events(*lived(w, out, "leads", 2, start[0]["day"]), NAMES)
        cls.story = so_far.tell(cls.log, "Johnny", NAMES, 30, 60)

    def test_every_sentence_follows(self):
        self.assertGreater(len(self.story), 5)
        self.assertEqual(so_far.check(self.log, self.story), [])

    def test_a_changed_word_number_or_source_is_found(self):
        for key, value in (("words", "Johnny asked Marie because he was afraid."), ("to", 61), ("events", [0])):
            story = copy.deepcopy(self.story)
            story[1][key] = value
            if key == "to":
                story[1]["words"] += " "
            self.assertEqual(len(so_far.check(self.log, story)), 1, key)

    def test_an_event_that_never_happened_is_found(self):
        used = self.story[1]["events"][0]
        self.assertGreater(len(so_far.check([e for e in self.log if e["id"] != used], self.story)), 0)

    def test_an_unknown_kind_of_claim_is_refused(self):
        self.assertEqual(len(so_far.check(self.log, [{"claim": "feels", "words": "Johnny is ashamed."}])), 1)

    def test_refusals_in_a_row_and_stopping(self):
        log = so_far.events([(d, 0, 1, "no") for d in (3, 9, 20)], [], NAMES)
        self.assertIn("Marie has said no to Johnny 3 times in a row.", [s["words"] for s in so_far.tell(log, "Johnny", NAMES, 0, 30)])
        self.assertIn("Johnny hasn't asked Marie since day 20, when Marie said no. In the 30 days before day 30 it was 3 times. "
                      "Johnny has asked nobody since, so perhaps nothing was needed.", [s["words"] for s in so_far.tell(log, "Marie", NAMES, 30, 60)])
        log = so_far.events([(d, 0, 1, "no") for d in (3, 9, 20)] + [(40, 0, 2, "yes")], [], NAMES)
        self.assertTrue(any(s["words"].endswith("Since then Johnny has asked Ilya once.") for s in so_far.tell(log, "Marie", NAMES, 30, 60)))


if __name__ == "__main__":
    unittest.main()
