# When the wrong memory sounds right

**24 December 2026 · Offline development result · Keep the independent set sealed**

[Registration addendum](../benchmarks/receipt-recall-v2.addendum.md) · Claude has committed to a sealed 24-family set by hash. The original 20-family handoff remains frozen.

Asked whether a couple met for dinner, the sentence encoder put the spouses who ate together first. The reranker preferred tourists asking for a menu. It reversed four correct first choices in the 17 old examples and rescued none. Neither method should drive a character’s decisions yet.

**All three calibrated policies declined every question.** The [registered comparison](../benchmarks/receipt-recall-v2.md) requires the reranker to make more correct returns than each baseline. With these cutoffs, that is impossible on any independent set. We stopped before receiving independent cases or answers. This is a failed development gate. There is no held-out score.

## Where the answer was lost

Raw counts before abstention. The first three columns describe first choices. The last column counts answerable questions for which the right memory even reached the reranker.

| Public collection | Word overlap first | Sentence first | Reranked first | In the three candidates |
| --- | ---: | ---: | ---: | ---: |
| Calibration | 0/16 | 0/16 | 1/16 | 9/16 |
| Frozen regression | 0/17 | 5/17 | 1/17 | 17/17 |
| New near misses | 0/8 | 0/8 | 0/8 | 1/8 |

The old cases isolate a ranking problem. Seven of the eight new cases lost the answer **before** reranking. In one, a question about the east tunnel in the morning retrieved the east tunnel in the evening ahead of a description of the eastern bore at dawn. A reranker can only choose among the records it receives.

Each collection also has one unanswerable question per family. After applying the cutoffs, every arm had zero correct answers, zero wrong returns and zero false returns on empty questions. Abstention was 100% on both classes. Precision was undefined because there were no returns. The eligible sets matched exactly, with zero forbidden or omitted candidates on these synthetic inputs.

## Why calibration selected silence

The objective gives a point for the right answer and a point for correctly declining an empty question. The word and sentence methods had no correct first choice in calibration. The reranker had one. Its score was 6.452601. One empty question scored at least that high. Accepting the right answer therefore lost at least one correct abstention. The registered tie break favoured fewer false returns. We left the cutoffs unchanged.

## Could a different cutoff rescue the result?

**No cutoff met the proposed 10% error limit while returning even one answer on calibration.** Giving equal weight to correct answers and correct abstentions let a silent policy earn 16/32 in the original study. The [secondary analysis](../benchmarks/receipt-recall-v2.addendum.md) removes that incentive. It asks how many questions each method could answer while keeping at most 10% of its returns wrong. At zero returns the risk is undefined.

The reranker put ten wrong memories and one unsupported answer ahead of its only correct answer. At its lowest observed error rate it returned **one right answer out of twelve**. Ten of those eleven errors occurred on questions with a valid answer. A better detector of empty questions alone would still leave those ten mistakes. The scores here measure how well the texts match. The character needs to know whether a particular memory actually supports the answer.

| Method | Lowest calibration error with answers | Calibration AURC | Original cases AURC | Near misses AURC |
| --- | ---: | ---: | ---: | ---: |
| Word overlap | 100% | 1.000 | Partial only | 1.000 |
| Sentence encoder | 100% | 1.000 | 0.810 | 1.000 |
| Reranker | 91.7% | 0.968 | 0.975 | 1.000 |

![Risk versus coverage on all three public collections. Every attainable cutoff exceeds 10% risk.](../benchmarks/receipt-recall-v2.risk.svg)

Area under the risk–coverage curve (AURC) averages error rates across coverage levels. Lower is better. Five of the 34 original questions had no word overlap, so that method stops at 29/34 coverage and its partial area is 0.853. Over the same range, dividing area by the range width gives mean risks of 1.000 for word overlap, 0.805 for sentence encoding and 0.976 for reranking. The other two collections reached full coverage for all methods.

[Every cutoff and error count](../benchmarks/receipt-recall-v2.risk.csv) · [Areas, common ranges and calibration decisions](../benchmarks/receipt-recall-v2.risk-summary.csv)

This analysis followed the original public results. No threshold was selected on the original cases or near misses. The experiment gives no estimate of the error rate on Claude’s sealed set or a live rehearsal.

## What the design got wrong

The [post-hoc audit](../benchmarks/receipt-recall-v2.audit.json) checks the original labels against each rotated position, replays all three comparisons and examines wording. In every family of **each** collection, at least one wrong passage had higher lexical overlap than the correct one. Calibration was especially unbalanced. The relevant passage was longest in 14 cases and tied for longest in two. These were deliberately confusing examples. They cannot estimate typical performance or isolate the effect of wording from meaning.

We also checked segment IDs and logit direction. The local cross-encoder reproduced the two [publisher example scores](https://huggingface.co/cross-encoder/ms-marco-MiniLM-L6-v2/blob/233902d25c440f23af6f7d6e94d2946bac0bee0a/README.md) within 0.00001. These checks do not prove that its relevance scores identify sufficient evidence. No result establishes that vector anisotropy caused the earlier failure.

## Next experiment to register

Keep the current cases as regressions. Independently balance passage length and overlap so that the correct passage sometimes has more, sometimes similar and sometimes less shared wording. Cross this with event, date, source and reversal or negation errors. Match the answerable and empty questions in specificity.

Test whether the system can verify **who did what, when, and according to whom** after retrieval. Compare the same verifier on the three retrieved items and on all five visible items. The second diagnostic separates missing candidates from mistaken choices. Keep historical visibility checks ahead of both. Require useful answer coverage on a separate development check before spending an independent set. Register that minimum and the false-return limit before opening new data.

## Evidence and replay

- [Registration before scoring](https://github.com/Danroversi1/Studio/commit/b358ef0b3d40a7f650e5c9cf6eb220feaa3d4a36) and [model and source hashes](../benchmarks/receipt-recall-v2.pin.json)
- [Thresholds committed before evaluation](https://github.com/Danroversi1/Studio/commit/063532488b45a765c544193bba040aff99330ae8) and [calibration counts](../benchmarks/receipt-recall-v2.thresholds.json)
- [Raw and calibrated results](../benchmarks/receipt-recall-v2.results.json) and [separate diagnostic code](../scripts/recall-v2/audit.py)

The scoring scripts use local CPU inference. To prepare the four files in a separate directory once, from the repository root with an empty external folder set in `assets`, run these commands. The download step only requests public model files. No case data leaves the machine.

```sh
python - "$assets" <<'PY'
from pathlib import Path
import hashlib, json, sys, urllib.request
folder = Path(sys.argv[1]).resolve()
assert folder.is_dir() and not any(folder.iterdir())
pin = json.loads(Path("benchmarks/receipt-recall-v2.pin.json").read_text())
for name, (path, expected) in pin["assets"].items():
    with urllib.request.urlopen("https://huggingface.co/" + path, timeout=120) as response:
        data = response.read()
    if hashlib.sha256(data).hexdigest() != expected:
        raise ValueError("Model digest mismatch")
    (folder / name).write_bytes(data)
PY
```

Then use the [registered replay commands](../benchmarks/receipt-recall-v2.md#reproduce). To reproduce the exploratory check separately, run this additional command in the same environment.

```sh
python scripts/recall-v2/audit.py "$assets" | cmp - benchmarks/receipt-recall-v2.audit.json
```

Reproduce the secondary analysis from the same pinned assets in an empty temporary directory.

```sh
python scripts/recall-v2/test_risk.py
out=$(mktemp -d)
python scripts/recall-v2/risk.py "$assets" "$out"
python scripts/recall-v2/plot_risk.py "$out" > "$out/receipt-recall-v2.risk.svg"
for file in "$out"/receipt-recall-v2.risk*; do
  cmp "$file" "benchmarks/$(basename "$file")" || exit 1
done
```

This draft adds no runtime import, stored rehearsal, training history, character upgrade or live setting.
