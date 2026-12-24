"""Project one synthetic week through Studio and verify every authorized field."""
import json
from pathlib import Path
import subprocess

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]


def _time(point):
    if type(point) is not dict or set(point) != {"day", "beat"}:
        raise ValueError("Expected an exact story timestamp")
    d, b = point["day"], point["beat"]
    if type(d) is not int or type(b) is not int or not 0 <= b < 1440:
        raise ValueError("Invalid synthetic day or minute")
    return d, b


def _events(p):
    if type(p) is not dict or set(p) - {"id", "question", "words", "events"}:
        raise ValueError("Unexpected packet field")
    words = p.get("words")
    if type(words) is not list or any(type(v) is not str or not v.strip()
                                      for v in (p.get("id"), p.get("question"), *words)):
        raise ValueError("Expected a named synthetic packet with question and report texts")
    events = p.get("events", [None] * len(words))
    if type(events) is not list or len(events) != len(words):
        raise ValueError("Each report needs exactly one metadata slot")
    for e in events:
        if e is None:
            continue
        if (type(e) is not dict or set(e) != {"start", "end"}
                or not (1, 0) <= _time(e["start"]) < _time(e["end"]) <= (8, 0)):
            raise ValueError("Known event interval outside the synthetic week")
    return events


def _expected(p):
    events = _events(p)
    uid = p["id"]
    rows = [dict(id=f"{uid}-{i}", text=text, event=events[i], reader="observer",
                 source="assumption", sourceRef=f"statement/{uid}/{i}",
                 occurred=dict(day=8, beat=i+1), received=dict(day=9, beat=i+1))
            for i, text in enumerate(p["words"])]
    return dict(project="test", branch="v8/"+uid, reader="observer", question=p["question"],
                asOf=dict(day=10, beat=1, revision=2*len(rows)+6,
                          recordedAt="2026-12-24T00:00:00.000001Z"), receipts=rows)


def project(packets):
    """Only return the checked reader output. Missing event time stays missing."""
    if type(packets) is not list:
        raise ValueError("Expected a packet list")
    frames = []
    for offset in range(0, len(packets), 512):
        batch = packets[offset:offset+512]
        expected = [_expected(p) for p in batch]
        proc = subprocess.run(["node", "--import", "tsx", str(HERE/"observe.ts")],
                              cwd=ROOT, input=json.dumps(batch, allow_nan=False).encode(),
                              stdout=subprocess.PIPE, check=True)
        actual = json.loads(proc.stdout)
        # Compare canonical JSON, so a boolean cannot pass as a numeric clock.
        if json.dumps(actual, sort_keys=True) != json.dumps(expected, sort_keys=True):
            raise ValueError("Visibility, provenance or event metadata violation")
        frames.extend(actual)
    return frames
