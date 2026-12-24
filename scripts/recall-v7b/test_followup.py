import unittest
from normalize import normalized
from pairing import parse_event
from crossover import permutations


class Followup(unittest.TestCase):
    def test_balanced_archives(self):
        for kind in ("support","denial","empty"):
            for target in (0,1):
                a,b=permutations(kind,target)
                self.assertEqual([i for i in range(4) if a[i]==b[i]],[target])
                for r in (a,b):
                    self.assertEqual(sorted(r),list(range(4)))

    def test_scope_around(self):
        self.assertEqual(normalized("Eli put wrapping paper around the box on Monday."),
                         "eli wrapped the box on monday")
        self.assertIsNone(parse_event(normalized("Eli was in room 7 around 17:05 on Monday.")))
        self.assertIsNone(parse_event(normalized("Eli was in room 7 at five on Monday.")))

    def test_time_without_loss_of_period(self):
        for raw,clock in [("noon","12:00"),("12:00 am","00:00"),("3:14 pm","15:14"),
                          ("half past two in the morning","02:30")]:
            with self.subTest(raw=raw):
                self.assertEqual(parse_event(normalized(f"Eli was in room 7 at {raw} on Monday.")).clock,clock)

    def test_unlicensed_instants(self):
        for t in ["Nine on Monday, Eli was in room 7.", "Eli was in room 7 at 9 am on Monday evening.",
                  "Eli was in room 7 on Monday morning."]:
            self.assertIsNone(parse_event(normalized(t)))
        self.assertEqual(parse_event(normalized("On Monday, Eli was in room 7 at 7 p.m.")).clock,"19:00")

    def test_scope_qualifier(self):
        self.assertIsNone(parse_event(normalized("Eli might have examined the box on Monday.")))
        p=parse_event(normalized("The pump was not inspected by Eli on Monday."))
        self.assertTrue(p.neg)
        self.assertEqual((p.actor,p.value),("eli","pump"))
