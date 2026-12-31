# How far does one hour travel?

Unselected offline sensitivity measurement. Freeze before generating any worlds. No numbered training round, no learning claim and no pass mark for a narrative effect. Reference code is Studio training PR 82 at 620269c14924abb4c864fc10556a672c255acab0. Keep the existing six_leads.OURS settings, leads graph, all learning, 12 stretches of 30, one new fixed teacher group 875002. All parameters are simulation assumptions. This is a test of simulator outcomes, separate from receipt delivery.

## Sampling and comparisons

Use 200 fresh independently generated worlds. World i = integer of first 16 SHA-256 hex digits of UTF-8 "night-reach-v1/world/i", i runs 0 through 199 in decimal. Independently seed NumPy default_rng with the same convention using "target" or "direction" instead of "world". Use one random target (uniform index 0 through 5) per world. Change their day-one availability by one hour. If zero, give one. If two, remove one. If one, give one on a direction bit of 1 and remove one otherwise. Eligibility, request load and outcome do not select the sample. Hold all other inputs fixed. Observe days one through seven inclusive.

Secondary comparisons on the SAME worlds:
* Apply that rule separately to each of the six in turn using the same direction bit for each target. Report for each lead. Compare Johnny with the mean of the five alternatives within each world. Do not count these as 1,200 independent observations.
* Replicate the exact original Johnny case, forcing day three to zero versus two hours for Johnny, all 200 worlds. Five days of possible effects through day seven. Report separately, including the fraction who had a request addressed to Johnny on day three before any answers could change.

## What counts

* Primary rate: any change by day seven in a directed request, recipient or response (helped, declined, unavailable). Compare by day and requester. Ignore row order, event and version IDs, private cues and the input itself. No requests counts as unchanged. Report 95% Wilson intervals. Report first change day and any difference strictly after the intervention day. Also count the cases where a request changes recipient or is made in just one arm.
* Visible reach: distinct people appearing on either side of a changed exchange over the week. Union both paths. Show the distribution including zeros, how many involve 3+ people, the mean and how many include an exchange between two people other than the target. This is contact in the recorded exchange. It is not proof both people perceived an unavailable request.
* Independently count lives with a difference in saved simulator work or beliefs after a day, at any point and still on day seven. Exclude hours supplied, identifiers, private input tags and scores. Count belief updates separately. Report how often only internal state differed and how often someone other than the target changed internally.
* Johnny comparison interval: resample the 200 paired world differences with replacement, 10,000 draws, percentile 95%, seed via the same convention using "bootstrap/0". Conditional on one shared trained prior. No claim of a real population effect or clinical/general human inference.

Reject interpretation on an identity/no-change mismatch, unwitnessed belief updates, an hour used twice, knowledge reaching others too early by the upstream check, pre-intervention divergence or a failure to reproduce. Report and investigate any such failure without selecting other worlds. No lucky replacement or success threshold. Preserve per-world aggregate rows only, never private state.
