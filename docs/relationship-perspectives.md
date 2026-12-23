# Relationship perspectives · 9.2

A director can try two conversations that share one character. A research peer asks for advice in the morning. A partner at home has a claim on shared time that evening. Either pair can exist alone. A fresh exploration starts from the approved opening and has no access to lessons from a previous run.

## Director review

1. In **Daily briefing → Character rules**, review the three tracked characters. They need current profiles and approved rules. Saving a newer draft preserves the previous approval.
2. Open **Relationship perspectives**. Pick the central character, a different partner for each conversation and one active concern for each partner. Review the suggested workplaces, standing and exchange. These are proposals. The director can edit each person's private view separately.
3. For each person, select an approved rule, how it should play in this relationship, their knowledge about their own stake, and their outlook. The behavior is the playable interpretation of that rule. A blank knowledge field cannot support a claim. Use **Knows** for a peer who can disclose their own mistake or a partner with an offer in hand. Use **Unknown** if that premise is unestablished.
4. Save the pair as a draft, then review and approve it. The active pair remains tied to those exact character rule revisions. New character approvals or changed profiles require a new review. Pair approvals can outlast a story day. A one-day opening instruction to hold back takes priority for that concern at the start of the run.
5. In **Watch**, compare **Approved relationships**, **Keep the meetings separate** and **Relationships off**. The middle setting removes only the transfer of attention between meetings. The last setting returns to the earlier engine with its usual opening moves. Switching views does not alter the film, the schedule or any saved run.

## What counts as a change

The partner's concern must win the normal competition for attention. Both characters need a live aim. Being in the same feed cannot create a second encounter for an approved pair. A partner who holds back cannot initiate. A morning conversation can leave the central character distracted. The other partner sees only their response. A postponed question allows one follow-up the next day if the concern still leads. A disclosed decision to pursue a separate opportunity ends that wait.

Each observer has a private history. A new action can confirm a fear, cast doubt on a previous reading or change the next question. One card per changed pair shows both perspectives and why each was read that way. The widest separation between open, guarded and strained supplies the director's question. Ties go to the earlier conversation. Quiet days add no relationship card.

These are limited dramatic assumptions. Stress within ten points of the character's threshold counts as strain. Directional trust below 35, a prior strained reading or a selected misbelief can color an ambiguous pause. Neither the timing nor these thresholds modify approved mood scores.

## Boundaries and continuity

- The editor can suggest a rule using names and words in approved notes. During an encounter the engine selects the partner by ID and uses the approved behavior, knowledge category and outlook. It never interprets free text as authority. Unframed concerns still use the earlier opening logic.
- Only the director can see the pair notes. Watch can display the exact original readings for a pinned approval in a separate disclosure. They stay outside the worker input, the saved seed, the episode packet and the characters' observations.
- A continuing run without a frame stays on its original policy. A changed approval during a framed run starts a fresh reading history with an explicit notice. Saved runs remain intact. Comparisons are local and are never applied to the scheduler.
- The migration creates no characters, pair approvals or events. Review the matching SQL checks under db/test before applying it. Reapplying an already recorded migration is unsafe.

## Local acceptance checks

Run the focused checks with synthetic cast members and no provider calls.

```sh
node --import tsx --test tests/unit/relationship-perspectives.test.ts tests/unit/frame-review.test.ts tests/unit/frame-watch.test.ts
```

The fixtures check that the morning changes the evening, the other partner learns no morning detail, a mistaken reading is reinforced or challenged by a later action, and the relationships-off comparison differs. They also isolate the transfer itself by keeping both conversations, holding the morning fixed and changing only whether distraction can carry across. These tests establish the mechanism. An actual film outcome depends on the director's approvals, the active concerns and the characters' state.
