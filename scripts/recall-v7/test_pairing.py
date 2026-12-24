import unittest
from pairing import parse_event as read, conflict, direction
from access import project


class PairingTests(unittest.TestCase):
    def test_two_positive_objects_and_reversed_role(self):
        q=read("Did Jo examine the map on Friday?")
        a=read("Jo examined the map on Friday.")
        for text in ("Jo examined the file on Friday.","Jo did not examine the file on Friday.",
                     "Jo did not examine the map on Monday.", "Mo did not examine the map on Friday.",
                     "Someone wondered whether Jo examined the map on Friday."):
            self.assertIsNone(conflict(q,a,read(text),disjoint=True))
        self.assertEqual(conflict(q,a,read("Jo did not examine the map on Friday.")),"opposite polarity")
        self.assertIsNone(direction(read("Did Jo show the map to Mo on Friday?"),
                                    read("Mo did not show the map to Jo on Friday.")))

    def test_functionality_requires_instant_scope_and_licensed_domain(self):
        q=read("Was May in room A at 12:00 on Tuesday?")
        a=read("May was in room A at 12:00 on Tuesday.")
        b=read("May was in room B at 12:00 on Tuesday.")
        self.assertIsNone(conflict(q,a,b))
        self.assertEqual(conflict(q,a,b,disjoint=True),"exclusive value")
        for text in ("May was not in room B at 12:00 on Tuesday.",
                     "May was in room B at 12:01 on Tuesday.",
                     "May was in room B at 12:00 on Wednesday.",
                     "May was in room B on Tuesday.", "May might be in room B at 12:00 on Tuesday."):
            self.assertIsNone(conflict(q,a,read(text),disjoint=True))
        self.assertIsNone(direction(read("Was May in room B on Tuesday?"),
                                    read("May was in room A on Tuesday."),disjoint=True))
        self.assertIsNone(conflict(read("Was May in room C at 12:00 on Tuesday?"),a,b,disjoint=True))

    def test_scope(self):
        r=project([dict(id="unit",question="future",words=["early","late"])])[0]
        self.assertEqual([x["text"] for x in r["receipts"]],["early","late"])
        self.assertEqual(r["receipts"][0]["received"]["day"],2)



class ExtraProbe(unittest.TestCase):
    def test_repetition_no_labels_in_vocabulary(self):
        from artifact import repetition
        rows=[dict(frame=i,label=k,question="one",texts=["a a a" if k else "a b c"])
              for i in range(32) for k in (0,1)]
        self.assertEqual(repetition(rows)["balancedAccuracy"],1.)


if __name__=="__main__":
    unittest.main()
