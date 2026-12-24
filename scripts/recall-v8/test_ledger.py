import unittest
from copy import deepcopy
from dataclasses import replace
from unittest.mock import Mock
from access8 import project
from ledger import Ledger, Reading, extract, validate, predict
from intervals import Stamp, Window

POS=Reading("cal","inspect","boiler","positive",.95)
TEXT="Cal inspected the boiler on Monday."


class ReceiptTests(unittest.TestCase):
    def test_reject_bad_output(self):
        for raw in [None,dict(actor="cal"),replace(POS,item="pump"),replace(POS,actor="nobody"),
                    replace(POS,confidence=float("nan")),replace(POS,confidence=2.0),
                    replace(POS,polarity="negative"),replace(POS,item=""),replace(POS,action="destroy")]:
            self.assertFalse(validate(raw,TEXT))
        for raw in [None,{},Reading("none","inspect","boiler","positive",.95)]:
            m=Mock()
            m.read.return_value=raw
            self.assertIsNone(extract(m,TEXT if type(raw)!=Reading else "None inspected the boiler on Monday.","s")[0].claim)

    def test_materialization_before_question_and_replay(self):
        f=project([dict(id="t",words=[TEXT],question="Who?")])[0]
        model=Mock()
        model.read.return_value=POS
        ledger=Ledger(model,"test")
        r=ledger.ingest(f)
        self.assertEqual(r[0][0].claim.source,"statement/t/0")
        self.assertEqual(r[0][0].claim.window,Window(Stamp(1,0),Stamp(2,0)))
        self.assertEqual(ledger.ingest(dict(f,question="When?")),r)
        model.read.assert_called_once_with(TEXT)
        for field,value in [("text",TEXT+" Edited."),("reader","other"),("sourceRef","other"),
                            ("received",{"day":10,"beat":1})]:
            other=deepcopy(f)
            other["receipts"][0][field]=value
            with self.assertRaises(ValueError):
                ledger.ingest(other)
        self.assertEqual(ledger.writes,1)

    def test_metadata_precedence_and_fallback(self):
        m=Mock()
        m.read.return_value=POS
        event=Window(Stamp(1,460),Stamp(1,461))
        self.assertEqual(extract(m,"Cal inspected the boiler.","r",event)[0].claim.window,event)
        self.assertIsNone(extract(m,TEXT,"r",Window(Stamp(2,100),Stamp(2,200)))[0].claim)
        self.assertIsNone(extract(m,"Cal inspected the boiler.","r")[0].claim)
        m.read.return_value=replace(POS,confidence=.25)
        hybrid,learner,rule=extract(m,TEXT,"s")
        self.assertEqual(hybrid.method,"rule")
        self.assertIsNone(learner.claim)
        self.assertEqual(hybrid,rule)
        self.assertIsNone(extract(m,"Cal might have inspected the boiler on Monday.","s")[0].claim)

    def test_directed_denial_order(self):
        model=Mock()
        model.read.side_effect=lambda text:replace(POS,polarity="negative" if "never" in text else "positive")
        frames=project([dict(id="room",question="Did Cal inspect the boiler on Monday?",
                             words=["Cal never inspected the boiler on Monday.",
                                    "Cal inspected the boiler on Monday morning."])])
        r=predict(model,"trial",frames)[0]
        self.assertEqual(r["hybrid"]["links"],[dict(support=1,denial=0,rule="opposite polarity",relation="during")])
        self.assertFalse(r["equal"]["links"])
        self.assertEqual(len(r["receipts"]),2)
