# When the right memory comes second

**24 December 2026 · Synthetic development pilot · No change to cast scores**

Asked whether a couple met for dinner, the word vectors ranked two tourists asking for a menu above the spouses who ate together. The distractor repeated “couple” and “dinner.” The same pattern occurred in all 17 deliberately difficult examples. The relevant memory always came second.

**Keep this model out of character decisions.** It found useful candidates, but could neither choose reliably among them nor recognise missing answers. The [protocol](../benchmarks/receipt-recall-v1.md) and [inputs](../benchmarks/receipt-recall-v1.json) were [frozen before scoring](https://github.com/Danroversi1/Studio/commit/5d137bb62cbb80f4970ce6458f8d6f2293468c48). The local model file matched the published hash. Two executions produced identical [results](../benchmarks/receipt-recall-v1.results.json).

## What each method returned

Each of the 17 situations has one paraphrase with an answer and one related question with no answer. The columns below count a correct first choice, a correct memory anywhere in the first three, and how often the system correctly returned nothing on the second question.

| Method | First | Top three | Correct abstentions | Precision at 1 | Precision at 3 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Word overlap | 0/17 | 0/17 | 5/17 | 0/29 | 0/29 |
| Mean word vectors | 0/17 | 17/17 | 0/17 | 0/34 | 17/76 |
| Vectors, age and importance | 4/17 | 17/17 | 0/17 | 4/34 | 17/76 |

Precision counts relevant returns over all actual returns, including those on unanswerable questions. All methods returned something on every answerable question. Neither embedding method passed the registered comparison. Both produced more false returns than the lexical baseline. A related memory can still be useful context. This test scores whether it answers the specific question.

**Visibility passed in these fixtures.** Every query had five eligible records. Exact query matches from another person, a later receipt, the same beat and a late archive entry stayed out. Across all three methods and 34 questions there were zero ineligible candidates and zero omissions. Unit tests separately check branch and archive boundaries. This is a test of the reader using invented inputs. It gives no guarantee about the future live writer.

## Why did four results improve?

This [diagnostic](../scripts/receipt-recall-audit.ts) was designed after reading the ranks. In cases 2, 7, 8 and 14 the correct item had an authored importance advantage of 0.50 over the misleading item. It was also older. Holding every eligible importance value at 0.50 while preserving wording and receipt age [removed all four hits](../benchmarks/receipt-recall-v1.audit.json). The improvement depended on how the fixtures assigned importance. It cannot establish that a character learned what mattered.

To reproduce the diagnostic, first follow the registered local setup. Then run the following command from the same shell.

```sh
node --import tsx scripts/receipt-recall-audit.ts "$data_dir/vectors.json"
```

## What Marie could know

In the [separate authored control](../tests/unit/knowledge-probe.test.ts) Johnny promises an evening and cancels. Marie receives evidence about an obligation. The cancellation and the obligation stay fixed.

| Evidence available to Marie by the question | Supported conclusion about Johnny |
| --- | --- |
| He acknowledged the obligation before promising. Marie learned of that acknowledgement later. | He already knew. |
| She only saw him deal with it after promising. | When he first knew is unknown. |
| Reliable evidence explicitly establishes that he first learned after promising. | He found out later. |
| The relevant clue was withheld or arrived after the question. | When he first knew is unknown. |

This [reference function](../scripts/knowledge-probe.ts) checks the limits of the evidence. It does not simulate what Marie believed, whether she blamed him or what she did next. Her theory-of-mind score stays unchanged.

## Next comparison

Have an independent reviewer write fresh situations before opening the answers. Balance importance and age across relevant and irrelevant items. Compare a pinned local sentence encoder with the current baseline. Test choosing among the candidates separately from declining to answer. Keep the original 17 cases as regression checks only. For Marie, compare the character’s own recorded belief and next move against the reference without showing the reference to the character.
