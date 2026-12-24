"""Receipt-only extraction in an isolated, pinned CPU parser process."""
import hashlib
import json
import sys
from pathlib import Path


def extract(doc):
    root = doc[:].root
    subjects = [t for t in root.children if t.dep_ == "nsubj"]
    # Do not turn the passive patient into the actor, or guess between co-subjects.
    actor = None
    if len(subjects) == 1 and subjects[0].pos_ == "PROPN" and not subjects[0].conjuncts:
        actor = " ".join(t.lower_ for t in subjects[0].subtree if t.pos_ == "PROPN")
    action = root.lemma_.casefold()
    speaker = actor if action in {"report", "say", "announce", "tell", "state", "write", "claim"} else None
    obj = next((t for t in root.children if t.dep_ in {"dobj", "attr", "ccomp"}), None)
    # Record original wording for audit. No inferred synonym or ontology becomes a veto.
    phrase = doc[obj.left_edge.i:obj.right_edge.i + 1].text if obj is not None else None
    return {"actor": actor, "speaker": speaker, "action": action, "object": phrase,
            "negative": any(t.dep_ == "neg" for t in root.children)}


if __name__ == "__main__":
    folder = Path(sys.argv[1]).resolve()
    sys.path.insert(0, str(folder))
    import spacy
    import numpy
    if (spacy.__version__, numpy.__version__) != ("3.7.5", "1.26.4"):
        raise ValueError("Unexpected parser environment")
    path = folder / "en_core_web_sm" / "en_core_web_sm-3.7.1"
    h = hashlib.sha256()
    for f in sorted(x for x in path.rglob("*") if x.is_file()):
        h.update(str(f.relative_to(path)).encode() + b"\0" + hashlib.sha256(f.read_bytes()).digest())
    if h.hexdigest() != sys.argv[2]:
        raise ValueError("English parser changed")
    parser = spacy.load(path, exclude=["ner"])
    texts = json.load(sys.stdin)
    print(json.dumps([extract(doc) for doc in parser.pipe(texts, batch_size=1)]))
