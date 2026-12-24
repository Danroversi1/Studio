import json
from types import SimpleNamespace
import unittest
from unittest.mock import patch

import access8


def event(day=5, begin=41, end=55):
    return {"start": {"day": day, "beat": begin}, "end": {"day": day, "beat": end}}


class AuthorizationTests(unittest.TestCase):
    def setUp(self):
        self.packet = dict(id="trial", question="Did Lin inspect the stage?",
                           words=["Lin inspected it.", "Lin inspected it."], events=[event(), None])

    def test_three_clocks_metadata_and_unavailable_copies(self):
        packet = self.packet
        before = json.dumps(packet)
        # The empty archive also contains four prohibited exact-match traps.
        other = dict(id="other", words=[], question=packet["question"])
        frame, blank = access8.project([packet, other])
        self.assertEqual(blank["receipts"], [])
        self.assertEqual(frame["branch"], "v8/trial")
        self.assertEqual(frame["project"], "test")
        self.assertEqual(frame["reader"], "observer")
        self.assertEqual(frame["asOf"], dict(day=10, beat=1, revision=10,
                                            recordedAt="2026-12-24T00:00:00.000001Z"))
        a, b = frame["receipts"]
        self.assertEqual(a["text"], b["text"])
        self.assertEqual(a["event"], event())
        self.assertIsNone(b["event"])
        self.assertNotEqual(a["id"], b["id"])
        for i, item in enumerate((a, b)):
            self.assertEqual(item["occurred"], dict(day=8, beat=i+1))
            self.assertEqual(item["received"], dict(day=9, beat=i+1))
            self.assertEqual(item["sourceRef"], f"statement/trial/{i}")
            self.assertEqual(item["reader"], "observer")
            self.assertEqual(item["source"], "assumption")
        a["event"]["start"]["day"] = 2
        self.assertEqual(json.dumps(packet), before)

    def test_last_beat_and_no_metadata_default(self):
        last = dict(start=dict(day=7, beat=1439), end=dict(day=8, beat=0))
        missing = dict(self.packet, id="undated")
        del missing["events"]
        last_frame, missing_frame = access8.project([dict(self.packet, events=[None, last]), missing])
        self.assertEqual(last_frame["receipts"][1]["event"], last)
        self.assertEqual([r["event"] for r in missing_frame["receipts"]], [None, None])

    def test_bad_metadata_or_label_rejected_before_projection(self):
        with patch.object(access8.subprocess, "run") as run:
            bad = [None, [], [event()], [event(), None, None]]
            for item in (event(begin=55), event(begin=56), event(end=1440), event(day=0),
                         event(day=8), event(day=True), event(begin=4.0),
                         dict(event(), verdict=True), dict(start=dict(day=3, beat=4))):
                bad.append([item, None])
            for events in bad:
                with self.assertRaises(ValueError):
                    access8.project([dict(self.packet, events=events)])
            with self.assertRaises(ValueError):
                access8.project([dict(self.packet, expected="dispute")])
            run.assert_not_called()

    def test_independent_check_rejects_reader_clock_or_metadata_changes(self):
        for change in [dict(reader="other"), dict(event=None), dict(sourceRef="different"),
                       dict(received=dict(day=10, beat=1)), dict(occurred=dict(day=8, beat=True))]:
            handoff = access8._expected(self.packet)
            handoff["receipts"][0].update(change)
            result = SimpleNamespace(stdout=json.dumps([handoff]).encode())
            with patch.object(access8.subprocess, "run", return_value=result):
                with self.assertRaises(ValueError):
                    access8.project([self.packet])


if __name__ == "__main__":
    unittest.main()
