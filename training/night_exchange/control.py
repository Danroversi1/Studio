"""Explicit after-the-fact positive control. Run in an isolated copy, never replace the primary files."""
from pathlib import Path
import subprocess
import shutil
import sys
import json
import tempfile
import difflib
import hashlib

base=Path(__file__).resolve().parent
training=Path(sys.argv[1]).resolve()
out=Path(sys.argv[2]).resolve()
if out.exists():
    raise SystemExit('Use a fresh output path')
def transform(name,s):
    if name=='exchange.py':
        s=s.replace("to=['johnny']", "to=['armand']")
    if name=='fixture.py':
        s=s.replace("==['johnny']", "==['armand']").replace("'free'][0,0,", "'free'][0,3,")
    if name=='week.py':
        s=s.replace("'johnny'", "'armand'").replace("FIRST,PARAMS_CAST,0)", "FIRST,PARAMS_CAST,3)")
        target="        if self.stress and p['day']==6:"
        assert s.count(target)==1
        s=s.replace(target,"""        if self.stress and p['day']==3 and self.line=='revised':
            obsolete = verify(journal(self.root,'main',3))[2]
            require(scene(obsolete)!=scene(p),'obsolete scene was identical')
            head = self.status()
            rejected('invalid',self.studio.call,'scene',id=p['id'],text=scene(obsolete))
            require(head==self.status(),'obsolete scene changed corrected day')
            self.audit.append('Old D3 scene refused for the corrected D3 account')
"""+target)
        s=s.replace("fixture='studio-exchange-fixture-01'","fixture='studio-exchange-fixture-01/armand-posthoc'")
    return s

with tempfile.TemporaryDirectory() as t:
    root=Path(t)
    diff=[]
    for name in ('exchange.py','week.py','fixture.py','run.py','receiver.ts','PLAN.md','upstream.sha256'):
        old=(base/name).read_text()
        new=transform(name,old)
        (root/name).write_text(new)
        diff.extend(difflib.unified_diff(old.splitlines(True),new.splitlines(True),fromfile='a/'+name,tofile='b/'+name))
    try:
        subprocess.run([sys.executable,str(root/'run.py'),str(training),str(out)],check=True)
    finally:
        if out.exists():
            (out/'variant.diff').write_text(''.join(diff))
    result=json.loads((out/'evidence-1.json').read_text())
    assert any('Old D3 scene refused' in item for item in result['audit'])
    assert result['correction_vs_original'][0]['different_request_log']
    print('Post-hoc positive control passed')
