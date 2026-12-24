import unittest
from unittest.mock import Mock
from identity import role,augmented
from adapter import Store,readings,restore
from ledger import Extraction
from learn import Reading
from intervals import Claim, Stamp, Window
from access8 import project


class FullName(unittest.TestCase):
    def test_span_provenance(self):
        self.assertEqual(role("Ali Fox was here",0,7),("ali fox","zelia","Zelia was here"))
        self.assertIsNone(role("Friday was here",0,6))
        self.assertIsNone(role("Who?",0,8))
        self.assertEqual({len(t[a:b].split()) for t,a,b in augmented()},{1,2,3})

    def test_different_family_name(self):
        names=Mock()
        names.identify.side_effect=lambda t:role(t,0,7)
        m=Mock()
        m.read.return_value=Reading("zelia","inspect","brake","positive",.9)
        for name in ["Ali Fox","Ali Cox"]:
            claim=readings((m,names),name+" inspected the brake on Tuesday.","source")[0].claim
            self.assertEqual(claim.actor,name.lower())
            self.assertEqual(claim.source,"source")
        self.assertIsNone(restore(Extraction(claim,"t","t","t"),"ali fox","zelia").claim)

    def test_endpoints_and_ambiguity(self):
        m,names=Mock(),Mock()
        names.identify.side_effect=lambda t:role(t,0,7)
        m.read.return_value=Reading("zelia","inspect","brake","positive",.9)
        r=readings((m,names),"Ali Fox inspected the brake between 10 am and noon on Monday.","s")
        self.assertEqual(r[0].claim.window,Window(Stamp(1,600),Stamp(1,720)))
        self.assertIsNone(r[1].claim)
        names.identify.side_effect=lambda _t:None
        self.assertIsNone(readings((m,names),"Ali Fox inspected the brake on Monday.","s")[0].claim)

    def test_no_rewrite(self):
        m,names=Mock(),Mock()
        names.identify.side_effect=lambda t:role(t,0,7)
        m.read.return_value=Reading("zelia","inspect","brake","positive",.9)
        cache=Store((m,names),"fixed")
        f=project([dict(id="i",question="What?",words=["Ali Fox inspected the brake on Sunday."])])[0]
        self.assertEqual(cache.write(f),cache.write(dict(f,question="Who?")))
        self.assertEqual(names.identify.call_count,1)
        f["receipts"][0]["text"]="Changed"
        with self.assertRaises(ValueError):
            cache.write(f)
