"""Pin visibility and independently verify the full report list before ranking."""
import json
from pathlib import Path
import subprocess

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]


def project(packets):
    frames=[]
    for i in range(0,len(packets),512):
        out=subprocess.run(["node","--import","tsx",str(HERE/"observe.ts")],cwd=ROOT,check=True,
                           input=json.dumps(packets[i:i+512]).encode(),stdout=subprocess.PIPE)
        frames.extend(json.loads(out.stdout))
    for f,x in zip(frames,packets,strict=True):
        uid=x["id"]
        n=len(x["words"])
        rows=[dict(id=f"{uid}-{i}",text=t,reader="observer",source="assumption",
                   sourceRef=f"statement/{uid}/{i}",occurred=dict(day=i+1,beat=1),
                   received=dict(day=i+2,beat=2)) for i,t in enumerate(x["words"])]
        expected=dict(reader="observer",branch="v7/"+uid,project="test",question=x["question"],
                      receipts=rows,asOf=dict(day=n+4,beat=2,revision=2*n+6,
                                              recordedAt="2026-12-24T00:00:00.000001Z"))
        if f!=expected:
            raise ValueError("Visibility or provenance violation")
    return frames
