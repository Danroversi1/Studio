# What Marie learned from a yes

**Marie asked again because asking had worked.** In the offline experiment, Johnny answered her first request by proposing a time. Without learning, Marie came back with a time of her own. With learning, she repeated the request. Both removing her preference at that decision and withholding just the earlier credit restored her proposal. The observation itself stayed in place.

The change cleared a real score gap in **4 of 4 distinct dated histories**. It also exposed a problem with the reward. The policy rewards getting a proposal even if the same question has already earned one. It can reinforce asking indefinitely within the opportunities we give it. A pair of concrete proposals closes this experimental thread, so the control moved on while the learning arm kept returning. We have no evidence that Marie got closer to a date.

**The registered test failed, 0 of 4, with 3 required.** There were two extra home contacts per learning calendar. Neither had a corresponding control dinner. An added conversation is reported separately from a change in a later conversation both arms had. Ilya switched from proposing a test to offering help on a tie. His switch is excluded from the strict count. Nothing here establishes that the morning research exchange changed the evening at home.

## What Johnny could learn

In the control, each pair met twice. The first reply earned evidence when the other person returned, too late for use that day. The second meeting closed the thread. That left **zero** subsequent matched responses with earlier evidence.

In the additional scenes, Marie's renewed questions changed Johnny's own preference. In the last home conversation, on day 8 or 9, he offered to rearrange his plans. Ignoring his preference at that moment restored a specific time proposal. Keeping both questions visible and removing the credit from either one separately also restored the proposal. The earlier actions and remaining applicable credits stayed fixed.

This last check is **exploratory**. It is conditional on Marie having already changed the conversation. There was no corresponding reply in the control, so it earns no responder point. The mechanism also supports weak credit after an unanswered counterquestion. That path was tested on a synthetic pair. Silence did not explain Johnny's result here.

## Counting and coverage

The [registration](../benchmarks/learning-emergence-v2.md) and [fingerprint](../benchmarks/learning-emergence-v2.json) were committed in a06c7d0 before the control scan. The role policy draws on the approved codes and nightly verb lists. The numerical weights, local judgments and return windows are experimental assumptions. No profile, schedule, saved performance or live behavior changed.

The eight conditions cross three zero-or-one-day delays. Including consumed cues yields eight histories. Dropping cue-only differences yields four dated interaction histories. Removing dates leaves three orderings of the same pair-level choices. All four groups express one qualitative result from one private opening. They cannot estimate a population success rate.

| Across eight calendars | Eligible decisions | With earlier evidence | Supported gap < 0.25 | < 0.40 | < 0.60 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Initiator | 32 | 16 | 8 | 16 | 16 |
| Responder | 20 | 0 | 0 | 0 | 0 |

The fixed leader beats the runner-up by 0.125. In eight choices the previously tried move trailed by exactly 0.25, so it missed the first threshold. A single capped update could only tie there. The control gate passed on supported leads below 0.40. The caps stayed at 0.25 per lesson and 0.40 total per actor and concern.

| Dated group | Research starts | Home starts | Strict change | Extra home contact | Later matched evening |
| --- | ---: | ---: | --- | --- | --- |
| 1 | Day 1 | Day 1 | Marie | Yes | Fail |
| 2 | Day 1 | Day 2 | Marie | Yes | Fail |
| 3 | Day 2 | Day 1 | Marie | Yes | Fail |
| 4 | Day 2 | Day 2 | Marie | Yes | Fail |

Each row contains two report timings. Both had to pass. No pair split. Neither tied changes nor speculative responder results contribute to the primary count. No traced switch used low-confidence silence. Wrong attribution cannot be independently measured in this one-thread-per-pair design. Goal benefit remains unknown.

**Next test.** Keep both caps. Distinguish receiving a first offer from repeating a request after a usable proposal. Judge progress against what is still unresolved. Register a separate check for a conversation that ends or continues, alongside a later scene both arms independently reach. Freeze that test separately before evaluating it.

## Reproduction

The [control table](../benchmarks/learning-emergence-v2.control.json) and [paired results](../benchmarks/learning-emergence-v2.paired.json) contain summary counts and action codes. They share a control digest. The original input remains private. Reviewers without that opening can run the synthetic tests, including a positive matched-evening case, the unanswered peer question, the extra-reply proof and duplicate counting.

```sh
node --import tsx --test tests/unit/route-*.test.ts
```

For an authorized offline reproduction from the unchanged #55 private file, set OPENING to its local path.

```sh
node --import tsx scripts/route-fingerprint.ts < "$OPENING" | diff - benchmarks/learning-emergence-v2.json
npm run --silent benchmark:routes -- scan < "$OPENING"
npm run --silent benchmark:routes -- score < "$OPENING"
node --import tsx scripts/route-replies.ts < "$OPENING"
```

The scan runs only unrated controls. Score repeats the scan and stops before learning if the gate fails. Append --json to either command for the committed format. Valid measurement or pass exits 0, a measured score below target exits 1, and invalid input or a blocked score exits 2. The final script checks added replies separately and cannot affect the score. The private opening, calendar fingerprints and registered source are verified before any experiment. The original benchmark commands remain available unchanged.
