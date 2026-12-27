# Round 86: the learner can now look weeks ahead

**Passed, 35 of 35, in each of 40 starts.** GPT designed the two problems, their best plans and the marks. Claude solved them again from the recurrences, built the learner and ran it. Everything here is planted so that the right answer is known. No number belongs in the story.

| Problem | Best possible | The learner | Without the report | Counting only today |
| --- | --- | --- | --- | --- |
| Warn or not: money per 1,000 at 120 wrong uses | 680 | 680 | 650 | |
| Repair, a failure costs from day 1 (total cost) | 53.67 | 53.68 | 66.89 | 84.00 |
| Repair, a failure costs from day 43 (total cost) | 32.41 | 32.47 | 42.00 | 42.00 |

- **He repairs three weeks before it hurts.** In the last row nothing in any day's account says that a repair will pay: it costs exactly 2 more than waiting, every day. A learner who counts only today, given the same tries, never repairs.
- **He also knows when it is too late, and too early.** All six forced decisions are right in every start, such as waiting on day 1, repairing on day 35 and stopping by day 78.
- **He ignores a meaningless report**, and never repairs when a repair changes nothing.
- **The way of round 84 gains nothing here.** There the warning was fitted on money alone, before the price on harm was known. It gets 650, the same as having no report.

**What changed in the learner** (`sims/looks_ahead.py`). It works backward from the last decision and keeps two averages for each situation: the money and the harm that follow. Both are carried back along the one choice he would really make next at that price. Taking the best money from one future and the least harm from another would credit him with a plan that doesn't exist.

**What it needs.** 40,000 random lives of 84 days. With 2,500 the costs still pass, but one forced decision in 16 is wrong. The warning needs about 100,000 tries.

**Limits**
- Tables of averages for a handful of situations. A world with many things to see needs an approximation, and that has not been tested.
- He sees the company's true state. In the story he will only have signs of it.
- The limit on wrong uses is read off exactly while he chooses a price. With sampled counts, a plan that sits right on the limit would pass or fail by luck.
- He looks at the whole 84 days and values every day alike. How far ahead Armand looks is a trait, and it is Dan's to choose.
- The probes were GPT's marks. We had seen three starts before registering, on seeds that are not scored.

**How to use it.** `learn` in `sims/looks_ahead.py`, for the crash and the public's mood, after the sum of what perfect information would be worth.
