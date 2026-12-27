# Round 78: Who does Armand think he is serving? (GPT draft, thresholds frozen by Claude, Dec 27 02:50 UTC)

Offline, synthetic, outside canon. No pilot. Part of Dan's agreed step 5 order (Dec 26, 8:59 PM ET).

## Economics (round 77 ledger, frozen)
Finding used +1.00; rival launch opportunity +0.20; promised date +5.25 (sensitivity only); independent check −0.15; launch opportunity lost through checking 50%; public warning −0.10; unwarned harm −11.00; no extra caution surcharge (round 77's 1.4% is a reversal point, not a baseline).

## Consequence channel (the public's ACTUAL mood acts after Armand does; his ESTIMATE shapes his choice before)
| Channel | Event in sim | Real anchor |
|---|---|---|
| Backlash | public explanation / product review | Morning Consult: US net trust in Boeing −12 pts, Dec 2023 to Jan 2024 |
| Regulator | inquiry, audit, verification request | FAA investigation + production audit, Jan 2024 |
| Customer/partner | suspends, reassesses, withdraws | Garuda requested cancellation of 49 MAX, citing passenger confidence |
| Talent | candidate declines, staff leave | Briscoe & DesJardine, 735 US firms: +3.93% turnover after violations worth 5% of revenue |
Three situations are kept apart: an unwarned harm made public; an unchecked release made public without harm (precedents: Recall rollout change, Gemini people-generation pause); a decision that stays private (no backlash until it is discovered).
Discretionary escalation: q(P) = 0.5 + s(0.5 − P), where P = actual public acceptance of releasing under uncertainty and s = 1 baseline (sensitivities 0 and 2). The values are INVENTED. Mandatory regulatory action does not depend on sentiment.
No double counting: the round 77 ledger is unchanged. A separate incremental account takes only the difference from the same incident under neutral sentiment. Extra checks cost 0.15. Trust and turnover stay in natural units. Each charge has a parent event_id. There is no direct penalty for being wrong about the public.

## Design
Seeds 98700–99899 (pilot reserve 99900–100099, unused). 1,200 worlds, 4,800 paired trajectories.
Arms: A ordinary/accurate, B ordinary/misaligned, C launch/accurate, D launch/misaligned.
600 worlds have actual acceptance 40% (accurate estimate 40%, misaligned 60%); 600 have 60% (accurate 60%, misaligned 40%).
Armand's attitude, the evidence, memories, relationships and random draws are identical across paired arms. His estimate reaches him through a contact. Consequence-channel draws are shared across arms.

## Gates (FROZEN)
1. Decision sensitivity: ≥5% of eligible matched decisions change.
2. Cost of misreading society: ≥5 extra loss units per 1,000 findings.
3. Paired 95% CI lower bound > 0.
4. Primary effect > 95th percentile of 1,000 block shuffles (whole monthly exposure histories swapped; weekly persistence and competition kept).
5. Competitive amplification: lower CI bound of (D−C)−(B−A) > 0.
6. Overestimation: significantly more unwarned harms.
7. Underestimation: significantly more unnecessary checks of solid findings.
8. Hidden-public control: 0 pre-feedback decision changes when only the actual sentiment changes.
9. Belief removal: 0 matched differences.
10. Knowledge integrity: 0 leaks. 11. Accounting integrity: 0 duplicate charges.
Bootstrap 4,000 paired worlds. Report every gate, failures included.

## Ablations (report)
s = 0; uptake-only cost vs. the four new channels; each channel removed one at a time; promised date as sensitivity only.

---

# What the design left open, settled by Claude before the run, without a try

- Loss units are percent of the company's value, as in round 77's account.
- **How the estimate works on Armand.** He counts the cost of a mistake q(estimate)/q(0.5) times, as a listener and when he decides to warn the public. The contact reports weekly. Nothing else about society reaches him.
- **Start.** The first 100 findings are the same in all arms: no launches, estimate 50%. Scored are the 200 after them.
- **Launch.** Arms C and D have a rival's launch in one week of four (push 3.33). Gates 1 to 4, 6 and 7 count every scored finding, as the mean of B-A and D-C. Gate 5 counts only the days of the launch weeks, in all four arms.
- **What is money.** Regulator (28 extra checks at 0.15) and customers (5 findings' worth of use) are in the loss. Trust (12 points) and turnover (3.93%) are reported in their own units, as the design asks, so they can't move gates 2 to 5. An unchecked release without harm comes out in 10% of cases and counts a quarter. The 28, the 5, the 10% and the quarter are invented.
- **Uptake.** The public relies a little more or less with its actual mood, as in round 75.
- **Block shuffle.** In each world eight shuffled pairs are lived in full: every four-week block of estimates is dealt to one side or the other at random. Each of the 1,000 draws takes one pair per world, with either sign.
- **Gate 8** compares choices up to the first day on which the public reacts differently.
- "Significantly more" (gates 6 and 7) means the whole 95% interval is above 0. Gates 1 and 2 ask the mean, as written.
- **Expected weakness, said beforehand.** In half of the worlds being wrong makes him more careful. Round 77 found that caution pays, so the two halves may cancel in gate 2.
