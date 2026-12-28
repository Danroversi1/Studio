# Round 85: who read it? The lab with teams of AI agents

> **Correction, December 28. Don't quote this round as the effect of volume or of nobody reading.** GPT read the lab
> after the round had run and found faults that hold up against the code. The result stays as it ran. The corrected lab
> is `sims/who_read_it.py`. A trial of it (100 labs, seeds 110000 to 110099, not registered) is below.

**Failed, 14 of 15 marks.** Dan, December 27: "We need to make this true to what its happening on frontier labs". The chain of rounds 40 to 84 stays from Jacques on. New is where a finding comes from: agents write 200 a week where people wrote 20, and Johnny can open 10. The code is `sims/agent_lab.py`, on 200 new labs.

| Lab | Findings made a week | Wrong and unwarned, per 1,000 | A week | Of the per 1,000: nobody ever knew | Somebody knew and let it go |
| --- | --- | --- | --- | --- | --- |
| People write | 20 | 47.5 | 0.9 | 4.7 | 42.8 |
| Agents, at the people's pace | 20 | 40.3 | 0.8 | 18.2 | 22.1 |
| Agents, ten times as much, no time to check it | 200 | 124.5 | 24.9 | 37.4 | 87.1 |
| The same, and what can't be checked waits | 200 | 40.0 | 8.0 | 13.7 | 26.3 |
| **Agents, and agents check what people can't** | 200 | 51.1 | 10.2 | 31.5 | 19.6 |
| That lab, and a second agent reads everything first | 133 | 47.3 | 6.3 | 19.0 | 28.3 |

- **The kind of failure changes.** With people, nine in ten of these findings got out after somebody knew. With agents who also check, six in ten got out and no person ever knew.
- **An honest Armand saves the people's lab and not the agents'.** If he always tells the public what he knows, the people's lab falls from 47.5 to 8.7. The agents' lab falls only from 51.1 to 33.2. He can't pass on what never reached him.
- **Nearly as safe per finding, eleven times as much harm a week**, because there is so much more.
- **Without help in checking, the jam decides everything.** Then even warnings that arrive go nowhere, because nobody has time.
- **Johnny can't read his way out.** Opening every finding without a warning saves 3.8 per 1,000. He finds more, and part of what he finds then stops with Armand.
- **What he learns about where to look is worth nothing** (−0.1 [−0.6, 0.4]). He learns from what he opens and from the few wrong ones that come back, and ten openings in 200 are too few.

**The mark that failed.** A second agent reading everything first should have left at least 4 fewer per 1,000. It left 3.8 [2.2, 5.3]. It cuts "nobody knew" from 31.5 to 19.0, and then Armand lets more go (26.5 against 17.9). We had tried 32 labs before and put the mark too close to what they showed.

**What the result depends on**

| Number | Where it comes from | What if it is different |
| --- | --- | --- |
| Agents miss 28% of what is shaky | A code review benchmark, [arXiv 2610.13668](https://arxiv.org/abs/2610.13668), best agent | **At 10% the agents' lab is safer than the people's per finding (−22), and "nobody knew" hardly grows.** At 50% it is much worse (+33) |
| Two agents' misses are 0.64 alike | One model run twice on paper reviews, [arXiv 2612.05742](https://arxiv.org/abs/2612.05742) | Little change between 0.3 and 0.95 here. Round 88 looks closer |
| Jacques and Armand can check 10 each a week | Ours | At 20 people do better, and the agents' lab is 17 worse. That verdict is open |
| 200 findings a week against 20 | Ours. Anthropic reports about 10 agents at once for a typical researcher at the daily peak | Not varied for the main lab |
| Johnny misses half in other people's work | The same benchmark, where the half holds by construction | Little change at 10% |

**Limits**
- That a missing warning in a lab is missed as often as a bug in code is our assumption.
- "What can't be checked goes through" is a rule we wrote, and it makes the jam. That is why the main lab is the one where agents help.
- Armand's silence is learned as in the old lab. Real CEOs differ.
- GPT's criticism of this design hasn't been read yet: ChatGPT couldn't be reached. The marks were fixed without it.
- Agents here are tools. They fear nobody and hide nothing. METR's worry about agents that could work around their monitors isn't in it.

## What GPT found, and what a trial of the corrected lab says

| Fault in `agent_lab.py` | In the corrected lab |
| --- | --- |
| Agents miss 28.1% and people 10%, so much of "nobody ever knew" is there before anybody reads | Both miss by the same draw, each at its own rate |
| Jacques still asks Johnny to take warnings out, which Dan has replaced | Off. `asks` brings it back |
| A warning found and a warning lost are one event | The agent's log and its summary are separate (`drops`) |
| `waits` never brings anything back | Renamed `withheld` |
| Johnny and the agent share a draw for false alarms, and he learns from the truth | His own draw. He learns from what he believes |
| Agents' warnings teach Johnny about speaking up | Only his own do |
| 133 checked findings are set against 200 | 133 against 133 |
| The people's lab had no helping agents (our own find) | Both labs have them |

Wrong and unwarned per 1,000 in the trial, with nothing dropped from summaries:

| Lab | Each misses | In all | Nobody ever knew |
| --- | --- | --- | --- |
| People, 20 a week | 10% | 33.9 | 3.9 |
| People, 20 a week | 28.1% | 41.3 | 9.4 |
| Agents, 200 a week | 10% | 23.7 | 9.8 |
| Agents, 200 a week | 28.1% | 49.5 | 30.1 |

- **Neither cause does it alone.** More misses alone add 6, more work and agents alone add 6, and both together add 26.
- **"Nearly as safe per finding" doesn't hold.** It leaned on a people's lab without help. It is 24 or 50 against 34, by how much agents miss.
- An always-honest Armand still helps people far more: 33.9 to 4.1, and 41.3 to 9.6 when people miss 28.1%. With agents who drop one warning in ten it is 53.0 to 35.9, and 28.8 to 16.4 when they miss 10%.
- With one warning in ten dropped, 5.8 of the 35.9 that nobody knew of stood in an agent's log. That rate is our guess. According to PubMed, summaries by language models are nearly five times as likely as people's to claim more than a study supports (Peters and Chin-Yee 2025, [DOI](https://doi.org/10.1098/rsos.241776)), which gives a direction and no rate.
- A second agent, 133 against 133: 51.1 to 44.0, and "nobody knew" 34.5 to 19.2.

The rest of GPT's answer is still to be read. No round on the corrected lab is registered before that.
