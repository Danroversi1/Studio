"""Usage: python3 run.py /path/to/Studio/training /new/output/directory"""
import hashlib
import json
import os
from pathlib import Path
import platform
import subprocess
import sys
import unittest

here=Path(__file__).resolve().parent
training=Path(sys.argv[1]).resolve()
out=Path(sys.argv[2]).resolve()
out.mkdir(parents=True,exist_ok=False)
if not __debug__:
    raise SystemExit('Run without optimizations')
env={**os.environ,'PYTHONPATH':str(training),'PYTHONDONTWRITEBYTECODE':'1',
     'OPENBLAS_NUM_THREADS':'1','OMP_NUM_THREADS':'1','MKL_NUM_THREADS':'1','VECLIB_MAXIMUM_THREADS':'1'}
def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()
def launch(args,log,where=here):
    with (out/log).open('w') as f:
        res=subprocess.run(args,env=env,cwd=where,stdout=f,stderr=subprocess.STDOUT)
    if res.returncode:
        print((out/log).read_text()[-2400:])
        raise SystemExit(f'Failed: see {log}')
    print(log, 'OK',flush=True)
for line in (here/'upstream.sha256').read_text().splitlines():
    expected,file=line.split()
    if sha(training/file)!=expected:
        raise SystemExit(f'Upstream changed: {file}')
print('Pinned source checks OK',flush=True)
# unittest loaders restricted to the two suites even in a full Studio checkout
launch([sys.executable,'-c',"""import unittest,sys
loader=unittest.TestLoader()
suite=unittest.TestSuite(loader.discover('tests',pattern=p) for p in ('test_lives.py','test_six_leads.py'))
res=unittest.TextTestRunner(verbosity=2).run(suite)
sys.exit(0 if res.wasSuccessful() and res.testsRun==19 else 1)
"""],'upstream-tests.txt',training)
for i in [1,2]:
    launch([sys.executable,'week.py',str(out/f'evidence-{i}.json')],f'run-{i}.txt')
if (out/'evidence-1.json').read_bytes()!=(out/'evidence-2.json').read_bytes():
    raise SystemExit('FAILED reproducibility')
result={'evidence_sha256':sha(out/'evidence-1.json'),'repeated_identically':True,
        'platform':platform.system()+' '+platform.machine(),'python':platform.python_version(),
        'numpy':subprocess.check_output([sys.executable,'-c','import numpy;print(numpy.__version__)'],text=True).strip(),
        'node':subprocess.check_output(['node','-v'],text=True).strip(),
        'source':{f:sha(here/f) for f in ('PLAN.md','upstream.sha256','run.py','exchange.py','fixture.py','receiver.ts','week.py')}}
(out/'verification.json').write_text(json.dumps(result,indent=2)+'\n')
print('Reproduced byte for byte:',result['evidence_sha256'])
