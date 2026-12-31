# Round 137: lives that are kept, where people are the same everywhere

**Failed on one mark of nineteen**, on 600 new couples (seeds 140750 to 141349; scored from 141350). Dan asked for learning that is kept. GPT chose the marks with Claude before the run and picked the two worlds after seeing practice results. It describes the simulator and not real people.

## What was asked
Two people live through 90 occasions with each other, are saved after each 30, and then meet in combinations of place and circumstances never seen before. Does the one who kept that life foretell the other better than one who starts anew?

## Results
Brier x100, less is better, both of them together.

| Way | Error |
| --- | --- |
| Best possible on the same history | 2.70 |
| Everything taken to reach | 3.04 |
| **Kept life, having learned how far it reaches** | **3.07** |
| Always half of it taken to reach | 3.09 |
| As much practice in one place only | 3.50 |
| One learned number about the other | 3.57 |
| Only the last stretch | 3.66 |
| New: knows people, not this one | 4.03 |
| Another one's life in place of the other's | 4.70 |

- **A kept life makes 24 in 100 fewer errors than none.** Johnny 1.00 better, Marie 0.93.
- **It is this very person.** Another one's life is worse than none.
- **Of two who did things equally often** he tells which way they part in 70 of 100 new situations.
- **A saved life and one never saved go on the same,** to the last digit, for twenty more occasions.
- **If the other has changed out of sight,** a kept life is 0.76 worse than none, and still 0.71 after twenty more occasions.

## The mark that failed
Where nobody is the same in new situations, keeping a life may cost at most 0.1. It cost 0.080, with a 95% interval up to 0.114. The mean is inside, the interval isn't, so it counts as failed. It isn't run again with an easier mark.

## The simple rule
Always taking half of it to reach does as well here (3.09). Where nothing carries over, that rule costs 0.39 and having learned the reach costs 0.08.

## What it rests on
The gain falls to 0.46 for Johnny and 0.37 for Marie if people are 0.7 alike from place to place, and to nearly nothing at 0.3. It is 0.26 and 0.23 if circumstances do twice as much together. Taking 60 of 100 parts of the possible gain fails with 10 occasions a stretch instead of 30, and with 5 people known before instead of 20.

## True by construction
See separately.md: people weigh circumstances the same way everywhere, the save is exact because everybody goes on from saved numbers, Johnny and Marie are drawn alike. "One who changed" was put in; how much it costs was not.

## Worth little in the one decision
Guessing the place she might want: 0.32 of 38 points. Asking is nearly always better.

## The canon line
It holds. He sees that others are different, and he is most wrong about somebody he knows well who has changed.

## Not in it
Wants, feelings, forgetting, the approved pasts, the other characters. This is learning to know somebody, not yet what to do.
