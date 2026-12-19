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

## Phase 8.2 · Review evidence

On the open story day, choose **Check for evidence** on an unresolved concern. Studio reads the existing film data on demand. It makes no model calls and needs no new migration. To include market movements, choose an active stake when opening a concern and [link a local contract to that stake](market-stakes.md).

- **News** comes from the character’s own last seven calendar days of media snapshots through their routine knowledge cutoff. Publication, retrieval and snapshot dates must all be within reach. Up to five unused headlines are ranked by shared words with the title and active stake. Two qualifying words are required. The words explain the suggestion. Inspect the original source where available, especially when thresholds or dates differ. Coverage alone cannot tell you whether the character saw it.
- **Markets** use the exact cutoff date and preceding date. Both readings must exist, fall within 0–100 and differ after rounding the change to tenths of a percentage point. Studio checks the director’s Yes or No interpretation, active link, local subscription, pause status, current question and deadline. A rising Yes price makes a No-linked outcome cheaper. The director decides what that means emotionally. Context-only links are excluded.
- **Time** uses the film’s buffer anchor or first snapshot. Protagonists stay one day behind. Other roles stop at the open day. With no anchor, Studio cannot date evidence. A same-day report and price change do not establish order or causation. Count a shared development once. Original links can lead to pages updated after the cutoff.

Choose **Review evidence**, select the effect, enter a new intensity and explain what the character took from it. **Approve evidence** rechecks the displayed source on the server before calling the existing approval function. A concurrent change to the concern or day is checked again in the database. Source reads and approval are separate transactions. The approved note records a compact marker, date, source, abbreviated headline or contract question, price movement where applicable and the director’s interpretation. Source URLs are available during review. The note remains private to the director. Rehearsal continues to receive only the existing opted-in subtext.

The suggestion list skips an approved item ID, matching normalized headline or contract/date for this concern. An article revised under the same ID stays suppressed. Withdrawal restores eligibility. Paraphrases, cross-source duplication and manual notes still need director judgment. The source marker supports filtering within the panel. It is editable text through the existing director approval API and supplies no independent proof of provenance. No signal automatically changes a concern, emotional score or character knowledge.

## Phase 8.3 · Emotional influence

**Open concerns → Check for evidence & market influences → Market influence** works for any unresolved concern on the open story day, including characters without a stake or media bubble. Pick an active prediction market from this film, decide what a rise in the Yes price would do to intensity, and explain why. The opposite direction applies when the price falls. Approve the link. To change it, select the same market and approve a replacement. Removal and replacement retain the previous record. A resolved concern offers no suggestions. Its links can become active again if reopened.

A director can then review a suggestion, reverse its direction or ignore it. Approval requires a resulting intensity and a written interpretation. No automatic edits, scheduled AI work or new canon events occur. The existing stakeholder context labels stay intact. A direct Yes/No stake match takes precedence over an influence for the same concern and market. Prices describe changing expectations. A sandbox disclosure can worry Armand even if it concerns another lab and says nothing conclusive about his system.

### First rehearsal in Emergence

These are optional interpretations for the director to test. No film data is seeded.

| Concern | Market to consider | If Yes rises |
| --- | --- | --- |
| Armand worries that monitoring changes behavior | OpenAI sandbox disclosure | Raise if he doubts how well his own evaluations generalize. |
| Johnny questions the release decision | Independent audit legislation | Lower if outside scrutiny reassures him. Raise instead if he fears discovery. |
| Jacques feels competitive pressure | Rival at the top of the model ranking | Raise if he expects pressure to compromise a safety threshold. |
| Intelligence director worries about a briefing | A lab announcing AGI | Raise if a public claim makes independent corroboration harder before a decision. |

For Marie’s relationship with Johnny, a missed commitment is stronger evidence than any market on the present board. Leave such concerns unlinked until there is a credible connection.

### History and safeguards

**Fill missing prices** appears for an eligible influence without the two required readings. It requests one week per contract ending at the earlier of the character’s routine cutoff and the last complete UTC day. It adds only missing values to the film's shared Ticker. It leaves the regular daily refresh policy unchanged. Historical Polymarket readings use the last available sample per UTC date from the [v2 price history endpoint](https://docs.polymarket.com/api-reference/markets/get-prices-history). Kalshi uses Studio’s existing daily candlestick parser. Historical samples can differ in time from scheduled observations. No interpolation or forward filling is performed. A market that opened after the scene may have no usable history. A missing day, an unchanged price, changed contract terms or a paused market precludes a suggestion.

Approval rechecks the current link and signal. The new unique index protects active market/date markers per concern even when the director writes a different explanation. Withdrawal restores eligibility. This protection relies on Studio's standard marker. It cannot identify equivalent events across different contracts, hand-written notes or adjacent days. Review those together before deciding whether anything actually changed.

Apply `20261219040000_concern_influences.sql` after review. The migration adds a director-only table, an approval function and indexes. Check for duplicate active market/date markers on existing concerns before rollout. If present, review them with the director before migrating. Pre-migration evidence browsing continues with influence controls unavailable. Test both provider imports against a staging film and confirm the reading dates in the Ticker before using them for a scene.
