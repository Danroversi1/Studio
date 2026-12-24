import unittest
import ranges
from intervals import Claim, Stamp, Window, allen, opposite


def minute(start,end):
    return Window(Stamp(2,start), Stamp(2+end//1440,end%1440))


class Ranges(unittest.TestCase):
    def test_two_explicit_limits(self):
        for time in ("from 09:00 to 12:00", "from nine a.m. until noon",
                     "between 9 AM and 12 pm", "from 9am to midday"):
            with self.subTest(time=time):
                self.assertEqual(ranges.resolve("Rae inspected the brake "+time+" on Tuesday."),minute(540,720))
                self.assertEqual(ranges.resolve("On Tuesday, "+time+", Rae checked the brake."),minute(540,720))
        self.assertEqual(ranges.resolve("Tuesday between ten to noon and half past noon"),
                         minute(710,750))

    def test_one_limit(self):
        for term,low,high in [("before noon",0,720),("until noon",0,720),("after noon",721,1440),
                              ("at or after 12:00",720,1440),("at or before noon",0,721),
                              ("no later than noon",0,721),("strictly after 12 pm",721,1440),
                              ("no earlier than 12 p.m.",720,1440),("by 23:59",0,1440)]:
            self.assertEqual(ranges.resolve(term+" on Tuesday"),minute(low,high),term)
        self.assertEqual(ranges.resolve("Tuesday morning before 10:00"),minute(360,600))

    def test_edge_ownership(self):
        def claim(expr,neg):
            w=ranges.resolve("Tuesday "+expr)
            return Claim("lee","inspect","door",w,"never" if neg else "some",
                         "negative" if neg else "positive","b" if neg else "a")
        neg=claim("between 09:00 and noon",True)
        start,end=claim("at 9 am",False),claim("at noon",False)
        self.assertEqual(allen(start.window,neg.window),"starts")
        self.assertEqual(allen(neg.window,end.window),"meets")
        self.assertIsNotNone(opposite(start,neg))
        self.assertIsNone(opposite(end,neg))
        self.assertIsNone(opposite(end,claim("after noon",True)))
        self.assertIsNotNone(opposite(end,claim("at or after noon",True)))

    def test_reject(self):
        for time in ("from 11 pm to 2 am","between 9 and 11 am","from 7:00 to noon",
                     "from 12:00 to noon","between noon and noon","after 23:59","before midnight",
                     "between 09:00 and about noon","before 9","before 10:00 and after 15:00",
                     "before 15:00 or after 10 am","just before noon","after roughly 8pm",
                     "before noon Wednesday","between noon and 19:00 at 3 pm","at or after 25:00",
                     "after noon in the morning","from 09:00 through 11:00","at or before noon UTC"):
            self.assertIsNone(ranges.resolve("Tuesday "+time),time)
        self.assertIsNone(ranges.resolve("before noon"))

    def test_authoritative_window(self):
        event=minute(615,620)
        self.assertEqual(ranges.resolve("Before noon",event),event)
        self.assertEqual(ranges.resolve("Between 10:15 and 10:20 Tuesday",event),event)
        for t in ("before noon Wednesday","after noon","Tuesday between 10:15 and 10:19"):
            self.assertIsNone(ranges.resolve(t,event))
        self.assertIsNone(ranges.resolve("before noon Tuesday",{"day":2,"beat":10}))

    def test_single_time_unchanged(self):
        for t in ("Tuesday at 07:30","Monday at ten minutes before noon",
                  "The pump was inspected by Eli on Friday.","Saturday night","Sunday at 23:59",
                  "Tuesday at a quarter after seven in the evening","Friday at 04:12"):
            self.assertEqual(ranges.resolve(t),ranges.clock.resolve(t),t)


if __name__=="__main__":
    unittest.main()
