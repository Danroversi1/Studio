# Character concerns · Phase 8.1

## Emotional simulation audit

A character can have a good day while still fearing a particular outcome. Studio already models two timescales. Neither score identifies the specific question that remains open.

| Existing mechanism | What changes it | Implication for concerns |
| --- | --- | --- |
| Story stress and happiness | For tracked roles, two independent scores from −100 to 100 start at director values and accumulate dated approved changes. Event approval records the approved version once per involved character. Manual adjustments and approved relationship transfers use the same history. | A quiet story day preserves both scores. Linking an event again as evidence must add zero emotional points. |
| Daily mood | Up to 15 items from a real calendar day's media bubble are judged against enabled rules. Each item and rule pair counts once in the day's judgments. Weighted agreement sets a target of 5 + 5 × harmony. Mood moves 40% toward it, or 20% toward the character's starting mood on quiet days. | A new item about the same story can count again. A quiet day can ease mood while a concern persists. |
| Current mood display | The loader looks at the latest 30 daily rows. Changes recorded after the latest scored timestamp add (happiness change − stress change) / 40 to the current base, bounded to 0–10. A director override can set the base. | This uses recording time. Replaying a past scene from today's mood would introduce later information. |
| Voice and performance | Stress bands guide voice. A scene can temporarily override a feeling. Present-day writing can also use daily mood. | Leave voice settings intact. Let the director opt into a specific source of tension for room exercises. |
| Commitments, stakes and markets | A stake describes a future and its desirability. Directors can link it to a particular market contract. | Intensity measures how present the subject is to the character. Desirability and a market price cannot supply that intensity on their own. |

Audit paths include [state](../lib/characters/state.ts), [rules](../lib/sim/rules.ts), [daily inputs](../lib/mood/run.ts), [scoring](../lib/mood/score.ts), [current mood](../lib/mood/data.ts), [relationships](relationship-arcs.md) and [market links](market-stakes.md).

## Director workflow

Open a character and choose **Concerns → Open concerns → New concern**. All active characters are eligible. Choose a fear or aspiration, name it, explain how it began and specify what would resolve it. Set intensity from 1 to 100 and choose how it persists. The default holds it steady. Optionally link an active stake or an approved event involving that character. The picker shows up to 100 recent eligible event records.

Each approval takes effect on the open story day. **Through day** reconstructs earlier days read-only. The last approval on a day wins. Other entries remain visible in order.

- A quiet day is a story day without a new entry for this concern. The approved fade is 0, 2, 5 or 10 points per elapsed day. At 70 on day 3 with fade 5, the level on day 6 is 55. Reading it twice still gives 55.
- Reinforcing evidence raises the current level. Contradictory evidence lowers it. Enter the resulting intensity. Zero is dormant. Resolution requires an explicit decision and reason. Reopening requires a new positive level.
- One event can appear once per concern. Repeated manual evidence with the same normalized text is blocked. Different reports, paraphrases and recurring developments still require director judgment.
- Withdraw the latest entry to correct a mistake. This removes it from all reconstructions. Corrections remain visible on the open day with the original note and reason. Withdraw in reverse order to correct an older approval. Opening settings are fixed for the life of the concern.

Only directors can read or approve concerns. The optional room setting defaults off. For director exercises the model can receive the speaking character's five strongest active, opted-in subjects, kinds and intensities through the chosen day. It gets no concern notes, event details or resolution criteria from this panel. Separate existing room sources may include related information. Generated lines are logged and can imply private concerns. Review lines before sharing them. There are no additional AI calls, automatic news or market imports, changes to ordinary dialogue drafts, or writes to emotional scores.

## Rollout and checks

Apply `20261219030000_character_concerns.sql` before enabling use. It adds the ledger, read policy and approval function. No backfill is required. Missing or incomplete history makes the panel unavailable and room exercises continue without concern context. The current loader refuses histories of 1,000 or more entries per character to avoid reconstructing a truncated history. Paginate before expanding to automated evidence intake.

Run the unit suite and the full database suite against a disposable database. For a staging check, approve a concern from one character's event, verify the other character cannot select it, advance a story day, check the fade, resolve, then switch to the earlier day. Confirm unchanged stress and happiness and verify the director-only view with a collaborator account.
