# Round 69: Armand learns when to tell

**Passed, 7 of 7.** The lab is now an environment too (`sims/lab_env.py`): one finding at a time, with Armand's choices handed to a policy. With no policy it is round 66 draw for draw. He learned on 450 practice stories (87200 to 87649) and was scored on 600 others (87800 to 88399). Each story has its own launch-week push, from 1 to 5.

| What a harm nobody was warned of weighs for him | Tells on quiet days | Tells in launch weeks | Harm per 100 launch-week findings | Checks |
| --- | --- | --- | --- | --- |
| Nothing | 0 | 0 | 13.3 | 0 |
| A little (3.5) | 96 | 12 | 12.2 | 0 |
| Four times that (15) | 96 | 84 | 3.5 | 0 |
| Most (60) | 100 | 100 | 0.0 | 61 |
| His usual ways, nothing learned | 27 | 27 | 4.6 | 60 |

The shares count a story with nothing to tell as 0, so 96 and 84 mean "whenever there was something".

**What it shows.** The same man, with the same conscience, learns to be honest on quiet days and silent in launch weeks. His conscience doesn't change. A launch raises what honesty costs him, because a warned public may turn the finding down. He starts hiding at a push of about 1.6.

**He hides for almost nothing.** Always telling would bring him 203.7 per 100 findings by his own measure, and hiding in launch weeks brings 206.3. That is about 1% more for him, and 3.5 times the harm in those weeks.

**ML notes**
- This is the first policy of the night that isn't one answer for every day. It depends on what he sees.
- Seeing the push is still worth only 0.4 [-0.5, 1.2] to him against a policy that can't see it. The reward is nearly flat there, so the search could have settled on either. Two starts agreed for four of the five searches.
- "Most" pays less than telling and checking could: the search has room left.

**Limits.** The prices were picked on practice stories so that "some" falls where the answer changes. That it exists is a finding, how common it is isn't. At round 67's milder push (1.45) he tells in launch weeks too (92 in 100); at 3.33 he never does. The advantage over his usual ways comes mostly from checking less, and nearly vanishes if a check costs no time. An authored lab, and hundreds of practice lives no real person gets.
