# Story time in Studio · Proposed integration

## Director rule

A scene can reveal something to the audience out of order. A character can only use what reached them by that point in their own history. A character can suspect something earlier if the suspicion has an earlier basis. Suspicion cannot serve as verified evidence.

## Running locally in v12b

1. A fixed calendar identifies story events by project, branch, story day and within-day position. Dependencies must be strictly earlier and in the same history. Reject missing causes, cycles, reversed beats, duplicate IDs or a shifted required anchor before choices are calculated.
2. A witnessed finding supplies individually identified facts. Later recipients receive only the subset delivered to them. A question targets a missing category and cannot fill it. Expired views cannot see later receipts.
3. A speaker can publish only the intersection of what they know and what each required authority has cleared for that speaker and occurrence. The party model and exact permissions are fictional. No approval carries to the next interview by default.
4. Each path has its own in-memory ledger. The archive includes full event and delivery traces for primary scenarios, plus summary paths for the paired settings. The story clock tests recreate the original impossible dependency and check same-day ordering and branch isolation.

These checks validate structured inputs in this experiment. They cannot recognize a future detail smuggled into prose, and they do not yet run across live Studio.

## Proposed path into the daily engine

| Boundary | Change | What a director would see |
|---|---|---|
| Before a run | Require story event IDs, versioned fact IDs, subject or release file, origin, prerequisites and intended recipients for consequential evidence. Validate the entire dependency graph before running a policy. Separate story occurrence from screenplay order and the New York job date. | “R-17 cannot use these replay logs. They were created eleven days later.” |
| When a character chooses | Resolve the actor's information as of the story beat from witnessed and delivered versions. Feed only that view to code and prompts. Plans, hypotheses, private directions, public statements and outcomes have distinct meanings. | “Johnny knows this. Jacques has not received it.” |
| When information travels | Record the speaker, recipient and actual delivery. Evaluate disclosure permission separately for this audience, version and moment. An unauthorized statement stays unavailable even when its author knows the fact. | “Johnny can confirm the replay count. The method is outside this interview's clearance.” |
| When a lesson forms | Require a prior choice, an observed consequence and a receipt for the learner. Apply the update to subsequent choices only. | “What changed, who noticed, when it first affected a choice.” |
| When an earlier event changes | Fork from the last valid prefix, retain previous runs, invalidate dependent messages and lessons in the new branch, then replay only forward. | A named alternate history with the first divergent event. |
| When Watch or a writer's packet is assembled | Render the dated trace separately from editorial interpretation. Allow flashbacks. Keep hidden future information out of character context. | “How did she know?” opens the actual source and receipt. |

Use the existing project, generation and parent checks in daily.ts and the dated source cutoffs in sources.ts. Extend the recipient, release-file and version checks in known-risk.ts. Add structured references beside director-beats.ts text. Avoid inferring proof from unlinked free text. Where the source is absent, ask for provenance or leave the statement as an unverified belief. Do not silently shift a beat to a convenient time.

## Acceptance gates before rollout

- Editing, removing or replacing future evidence cannot change any earlier choice, score, dialogue input or learned weight. Exercise this across days and within one day.
- A new release file, a different history and another character's private copy cannot supply evidence without an explicit valid link and receipt.
- A correction creates a later version. Someone who has not seen it keeps their original belief. A withdrawal must not erase the historical record.
- A refusal to disclose, a failed delivery and a fact never known must render differently. A reporter must be able to ask a public question without access to its answer.
- Replay historical saves with their original rules. Compare candidate runs in isolation before changing live defaults. No live migration or cutover is included here.

## Snapshot reader added after scoring

[As of story day 18 · Branch 608-B · counterfactual](../benchmarks/learning-emergence-v12b.snapshot.json) is a projection from the registered primary deadline path with Ilya available and the method cleared. The reader expects a trusted fingerprint, branch, project and source type. Each receipt names the source, event day and beat, recipient, receipt time and branch. A clearance entry is never a receipt. The reporter cannot read Johnny's answer at the preceding beat on the same day. The tested snapshot is wholly fictional and cannot open as canon under its registered identity.

This projection was produced **after** scoring. It was not the starting state for v12b. The earlier registration remains intact. Recreate the projection with the following command.

```sh
node --import tsx scripts/post-crash-snapshot.ts | cmp - benchmarks/learning-emergence-v12b.snapshot.json
```

For future Studio integration, pin the approved parent revision, its hash, event versions and the starting story day in a trusted run manifest before any experiment. Derive a separate named branch for each registered change to that opening. Show the parent and deviations to the director. A caller cannot authenticate a snapshot by supplying its own digest. Production must resolve the reference from approved history. Each Watch card, morning brief and packet should carry its own cutoff and branch. Reject an impossible dependency and name the offending source and decision. Events on different days are legitimate when their order is causal.
