import unittest
from unittest.mock import patch

import study
from intervals import Claim, Stamp, Window
from ledger import Extraction


class Bridge(unittest.TestCase):
    def test_exact_alias(self):
        aliases = [{"id":"W", "name":"silver watch"}, {"id":"R", "name":"silver ring"}]
        self.assertEqual(study.identifier(aliases,"Silver watch"), "W")
        self.assertIsNone(study.identifier(aliases,"silver"))
        self.assertIsNone(study.identifier(aliases + [{"id":"T","name":"silver watch"}],"silver watch"))

    def test_withhold_before_model(self):
        reason = dict(unresolved="registry/unknown actor")
        self.assertEqual(study.registered(None,reason,"unknown","m")[0],reason)
        self.assertIn("unresolved",study.registered(None,{},"Jo plans to inspect the clock.","m")[0])

    def test_restore_only_verified_roles_and_time(self):
        w = Window(Stamp(1,0), Stamp(2,0))
        text = "Dara inspected the spare fuse on Monday."
        span = dict(actor="D",object="F",room=False,masked="Zelia inspected the pump on Monday.")
        def call(actor="zelia", item="pump", source="m", raw=text):
            c=Claim(actor,"inspect",item,w,"some","positive",source)
            with patch.object(study.adapter,"interpreted",return_value=(Extraction(c,"trained","ok","wording"),)):
                return study.registered(None,span,raw,"m")[0]
        self.assertEqual(call(),dict(action="inspect",actor="D",object="F",source="m",
                                     interval=[1,0,2,0],polarity="positive"))
        for case in [call("other"),call(item="fuse"),call(source="someone"),call(raw=text.replace("Monday","Tuesday"))]:
            self.assertIn("unresolved",case)

    def test_reason_accounting(self):
        key = {"bad":dict(unresolved="unknown")}
        for stage in ["registry","validator"]:
            result=study.stats(key,{"bad":dict(unresolved=stage+"/clock")})
            self.assertEqual(result["rejectionStages"],{stage:1})
            self.assertEqual(result["exact"]["tp"],0)
