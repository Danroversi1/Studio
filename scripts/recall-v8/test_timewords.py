import unittest
from intervals import Stamp, Window
from timewords import parse_window, resolve


def instant(day, minute):
    return Window(Stamp(day, minute), Stamp(day + (minute + 1)//1440, (minute + 1)%1440))


class ClockChecks(unittest.TestCase):
    def test_one_week(self):
        for day,name in enumerate("Monday Tuesday Wednesday Thursday Friday Saturday Sunday".split(),1):
            with self.subTest(day=day):
                self.assertEqual(parse_window(f"Bo checked the lock all day {name}"),
                                 Window(Stamp(day,0),Stamp(day+1,0)))
                self.assertEqual(parse_window(f"She never checked it on {name} morning."),
                                 Window(Stamp(day,360),Stamp(day,720)))
                self.assertEqual(parse_window(f"On {name}, that afternoon he went out."),
                                 Window(Stamp(day,720),Stamp(day,1080)))
                self.assertEqual(parse_window(f"{name} evening"),
                                 Window(Stamp(day,1080),Stamp(day+1,0)))
                self.assertEqual(parse_window(f"{name} 23:59"),instant(day,1439))

    def test_variants(self):
        cases = {
            "at a quarter past eleven in the morning":675,
            "a quarter to eight in the evening":1185,
            "ten to noon":710, "half past noon":750,
            "midday":720, "at 12 am":0, "at 12 p.m.":720,
            "twenty minutes before four in the afternoon":940,
            "at half past ten a.m.":630, "at 5:12am":312, "ten thirty pm":1350,
            "three o'clock in the afternoon":900, "at 8:09 p.m.":1209,
            "at 21:59":1319, "11:15 a.m.":675, "at 13:10 sharp":790,
            "at a quarter to midnight":1425, "at 10:00 at night":None,
            "at 10:00 pm at night":1320, "at 07:01":421,
            "at 8 pm":1200, "two oh five in the afternoon":845,
            "at half-past seven PM":1170
        }
        for expression,minute in cases.items():
            with self.subTest(expression=expression):
                expected = None if minute is None else instant(4,minute)
                self.assertEqual(parse_window(f"Was Raj in room 23 {expression} on Thursday?"),expected)
                self.assertEqual(parse_window(f"On Thursday, {expression}, Raj was in Room 23."),expected)

    def test_reject_ambiguous_or_invalid(self):
        for expression in ("morning and evening", "in the morning at 9 pm", "at seven",
                           "at 8:30", "noon or midnight", "at 6pm and 8pm", "at 24:00",
                           "about 5pm", "around 11:30", "after 13:00", "by noon",
                           "at 7:61 am", "at 7:60", "at 14 pm", "night", "at 24:20",
                           "before Friday", "later", "early morning", "after lunch",
                           "between nine and noon", "at 25:15", "at 10:30:45", "at 08:20 UTC",
                           "from 11:00 to noon", "around noon", "between 13:00 and 14:00",
                           "late morning", "at five or six", "at 12:7"):
            with self.subTest(expression=expression):
                self.assertIsNone(parse_window(f"Jan was present {expression} on Tuesday."))
        for t in ["At 10:15 AM.", "during the evening", "yesterday", None, {}, "", "by then"]:
            self.assertIsNone(parse_window(t))

    def test_every_clock_minute(self):
        for n in range(1440):
            hour,minute=divmod(n,60)
            meridiem="p.m." if hour>=12 else "a.m."
            for text in (f"{hour:02}:{minute:02}",f"{hour%12 or 12}:{minute:02} {meridiem}"):
                self.assertEqual(parse_window(f"Friday at {text} Bo was in room 14."),instant(5,n))
        self.assertIsNone(parse_window("Nine on Monday, Jo was in room 3."))
        self.assertEqual(parse_window("Nine on Monday morning, Jo was in room 3."),instant(1,540))

    def test_metadata_is_separate_from_a_statement(self):
        event=instant(3,600)
        for t in ("Mo checked the vent.", "On Wednesday, Mo checked the vent.",
                  "Mo did so Wednesday morning.", "Mo did so at 10 AM.", "Wednesday 10:00"):
            self.assertEqual(resolve(t,event),event)
        for t in ("Thursday", "Wednesday evening", "Wednesday 09:59", "9 pm", "after 3 pm"):
            self.assertIsNone(resolve(t,event))
        for bad in [Stamp(3,600),{"day":3,"beat":600},True,Window(Stamp(0,1),Stamp(1,0)),
                    Window(Stamp(3,2147483647),Stamp(4,0)),instant(8,1)]:
            self.assertIsNone(resolve("Wednesday morning",bad))

    def test_scope_is_about_the_time(self):
        self.assertEqual(parse_window("He put string around the hose Thursday."),
                         Window(Stamp(4,0),Stamp(5,0)))
        self.assertEqual(parse_window("Thursday at no point was Fred in room 123."),
                         Window(Stamp(4,0),Stamp(5,0)))


if __name__=="__main__":
    unittest.main()
