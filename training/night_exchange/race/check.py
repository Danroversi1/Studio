"""Literal D12/D15 and changed-body regressions. See PLAN.md for scope."""
import copy
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
from unittest.mock import patch

HERE = Path(__file__).resolve()
KIT = HERE.parents[1]
TRAINING = Path(sys.argv[1]).resolve()


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def verify_sources():
    for line in (KIT / "upstream.sha256").read_text().splitlines():
        checksum, name = line.split()
        if sha(TRAINING / name) != checksum:
            raise RuntimeError(f"Source changed: {name}")


def main():
    verify_sources()
    env = dict(os.environ, PYTHONDONTWRITEBYTECODE="1", OPENBLAS_NUM_THREADS="1",
               OMP_NUM_THREADS="1", MKL_NUM_THREADS="1", VECLIB_MAXIMUM_THREADS="1")
    results = []
    for _ in range(2):
        results.append(subprocess.check_output(
            [sys.executable, str(HERE), str(TRAINING), "--once"], env=env))
    if results[0] != results[1]:
        raise RuntimeError("The two cold runs diverged")
    print(json.dumps(dict(json.loads(results[0]), identical_cold_runs=2), indent=2, sort_keys=True))


def run(root):
    sys.path[:0] = [str(KIT), str(TRAINING)]
    import exchange as ex
    from exchange import require
    from fixture import CAST, FIRST, Fixture, PARAMS, WAYS, compared, decode, model

    source = (KIT / "receiver.ts").read_text()
    guard = "q.day===2 && q.revision===2"
    require(source.count(guard) == 1, "review the anchor adapter")
    (root / "receiver.ts").write_text(source.replace(guard, "q.revision===2"))
    ex.ROOT = root
    original_issue = ex.issue

    def issue(line, parent, day):
        request = original_issue(line, parent, day)
        request.pop("id")
        request["events"] = ([dict(type="hours", to=["johnny"], hours=0 if line=="main" else 2)]
                             if day == 12 else [])
        return dict(request, id=ex.digest(request))

    ex.issue = issue
    fixture = Fixture(root)
    clean = root / "clean"
    live = root / "race"
    log = ex.local(live)
    log.save("main", 0, fixture.opening, kind="start", engine=ex.ENGINE, why="test opening")
    mini, director = ex.Studio(live), ex.Studio(live)
    mini.call("init", project=ex.PROJECT, line="main", day=0, revision=1,
              parent=log.read("main")[1]["sum"])

    def status():
        return director.call("status")

    def packet(base, line, day, publish=True):
        request = issue(line, ex.local(base).read(line)[1]["sum"], day)
        if publish:
            request = mini.call("issue", input=request)
        path = ex.prepare(base, request, fixture.step)
        p = ex.publish(path)
        if publish:
            ex.deliver(mini, path)
        return p

    def reject(p, code):
        before = status()
        try:
            mini.call("submit", packet=p)
        except ex.Reject as exc:
            require(str(exc)==code, "wrong rejection")
        else:
            raise AssertionError("unexpectedly accepted")
        require(before==status(), "failed delivery moved receiver")

    prefix = [packet(live, "main", day) for day in range(1, 12)]
    # Snapshot the live archive before D12. It has never received old D12–15.
    for sub in ("lives", "notes"):
        shutil.copytree(live / sub, clean / sub)
    at, meta = log.read("main", 11)
    fork = dict(line="revised", number=0, kind="branch", lives=at, day=11,
                engine=meta["engine"], why="director revision 2, correct D12 hours",
                origin=["main", 11, meta["sum"]])
    branch = dict(line="revised", revision=2, day=11, parent=ex.expected(fork),
                  fromId=prefix[-1]["id"])
    old = prefix + [packet(live, "main", day) for day in range(12, 15)]

    # Use a coherent alternate report, not just a changed night digest.
    original = next(p for p in old if p["events"])
    receipt = mini.call("submit", packet=original)
    alternate = copy.deepcopy(original)
    e = alternate["events"][0]
    e["result"] = "helped" if e["result"] != "helped" else "declined"
    alternate["brief"][0] = ex.brief(alternate["day"], e)
    require(alternate["id"]==original["id"] and alternate["brief"]!=original["brief"], "conflict probe")
    reject(alternate, "conflict")
    text_only = copy.deepcopy(original)
    text_only["brief"][0]["text"] += " Changed."
    reject(text_only, "conflict")
    require(mini.call("submit", packet=original)==receipt, "lost original receipt")

    pending = mini.call("issue", input=issue("main", log.read("main")[1]["sum"], 15))
    mini.online = False
    called = []
    willing = model.willing

    def intervene(*a, **kw):
        if not called:
            head = status()
            require(head["line"]=="main" and head["day"]==14, "wrong old head")
            require(log.numbers("main")[-1]==14, "D15 had already committed")
            require(director.call("branch", **branch), "failed correction")
            revised = status()
            require(revised["line"]=="revised" and revised["day"]==11 and revised["revision"]==2,
                    "correction did not take")
            called.append(True)
        return willing(*a, **kw)

    with patch.object(model, "willing", intervene):
        path = ex.prepare(live, pending, fixture.step)
    require(called==[True], "no in-flight edit")
    obsolete = ex.publish(path)
    old.append(obsolete)
    try:
        ex.deliver(mini, path)
    except ConnectionError:
        pass
    else:
        raise AssertionError("disconnected transport accepted delivery")
    mini.online = True
    reject(obsolete, "stale")

    for branch_root in (live, clean):
        ex.publish(ex.stage(branch_root, fork))
    corrected = []
    for day in range(12, 16):
        reference = packet(clean, "revised", day, publish=False)
        actual = packet(live, "revised", day)
        require(ex.raw(reference) == ex.raw(actual), "revised packet mismatch")
        require(ex.raw(log.read("revised"))==ex.raw(ex.local(clean).read("revised")), "checkpoint mismatch")
        corrected.append(actual)
    reject(obsolete, "stale")
    final = status()
    require(final["day"]==15 and final["line"]=="revised" and final["parent"]==corrected[-1]["night"],
            "wrong terminal head")
    require(final["packets"]==old[:-1]+corrected, "receipt ledger")
    require(log.read("main",15)[1]["sum"]==obsolete["night"], "old D15 gone")
    require(log.check("main")==16 and log.check("revised")==17, "lineage")

    for line, hours in (("main",0), ("revised",2)):
        w, people = fixture.frozen()
        state, minds, _ = fixture.native_start
        w["free"][0,0,FIRST+11] = hours
        reference = model.live(w,PARAMS,state,minds,WAYS,FIRST+15,people)
        require(compared(*decode(log.read(line)[0])) == compared(reference["state"], reference["minds"]),
                "native end")
        answers = []
        for day in range(1,16):
            name, index = ("main",day) if line=="main" or day<=11 else ("revised",day-11)
            answers.extend(ex.verify(live / "outbox" / f"{name}-{index}.json")[0]["answers"])
        require(answers==reference["answers"].tolist(), "native requests")
    return dict(engine=ex.ENGINE, plan_sha256=sha(HERE.parent/"PLAN.md"), script_sha256=sha(HERE),
                receiver_sha256=sha(root/"receiver.ts"), edit_during="D15 first willingness evaluation",
                corrected_day=12, original_head=14, branch_anchor=11, revised_head=15,
                obsolete_D15="retained locally, stale at revised D11 and revised D15",
                active_receipts=len(prefix)+len(corrected), archived_receipts=len(old)-len(prefix)-1,
                matched_character_nights=len(CAST)*len(corrected), matched_corrected_packets=len(corrected),
                matched_native_histories=2, conflict_day=original["day"], unchanged_receipt=True,
                identical_delivery_id=True, changed_event_and_matching_brief="conflict", changed_text_only="conflict")


if __name__ == "__main__":
    if sys.argv[2:] == ["--once"]:
        with tempfile.TemporaryDirectory(prefix="exchange-race-") as tmp:
            print(json.dumps(run(Path(tmp)), sort_keys=True))
    else:
        main()
