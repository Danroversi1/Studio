# Observatory

In **Ticker → Observatory settings**, a director can select exercises and press **Save exercises**. Each film starts with the Observatory off. Clearing every exercise hides the dashboard and disables rehearsal links while retaining saved classifications. **Open Observatory** shows this film's active prediction markets. The dashboard reads data on demand. Browsing makes no model calls and records no history, approvals, mood changes or posts. Saving settings changes only this film’s Observatory preferences.

## Reading the dashboard

The research date is today in UTC, or yesterday when the daily refresh has not produced any readings for today. If neither date has readings, today is shown with gaps. The story date is separate. A director can see current research even when the story is weeks behind.

Daily and seven-day views compare Yes prices on the exact two dates shown. A missing or invalid endpoint leaves a gap. The change is rounded to one decimal place in percentage points. Each side must move at least one point after rounding. These are editorial thresholds, with no statistical confidence implied.

| Comparison | Forward pattern | Question to test |
| --- | --- | --- |
| Acceleration vs. oversight | AGI announcement up, law or audit requirement down | Who can authorize a demonstration? |
| Claims vs. evidence | Lab announcement up, external recognition down | What can the team sign its name to? |
| Autonomy vs. control | Self-improvement announcement and reported incident both up | Who can stop a run? |

Both signs flipped give the reverse exercise. The third pattern is a joint rise or fall. It does not imply a causal relationship. Related markets can cover different labs, problems, jurisdictions and deadlines. Inspect both sources. Never interpret the difference between their price levels as a probability.

Each panel ranks contract pairs by the smaller qualifying move. The summary counts themes with a signal in any pair. Select another pairing to inspect alternatives. The watchlist suggests topics from narrow English phrases. Unmatched questions remain visible outside comparisons. Choose a topic and press **Save topic** to pin it to that film’s subscription. Choose **Outside comparisons** to exclude it. Choose **Auto** and save to return to the wording-based suggestion. A changed question or deadline suspends the saved topic until reviewed. A stale editor must reload before saving again.

## Directing a rehearsal

Active, dated links identify cast members. Context-only links count here without scoring. Paused markets, superseded links, changed terms and withdrawn stakes cannot supply character motivations. A market can still appear in research without a character link.

A hypothetical exercise is available even without enough readings. Short prompts and private directing questions use fixed writing templates and stake wording. They do not establish anyone's beliefs. Use **Take to rehearsal** to open Relationships, choose any missing partner, open the pair and edit the shared cue. Only an exercise key, direction and optional cast IDs travel. The destination checks film membership of the selected characters and rebuilds the fictional cue from the fixed list. Prices, real market questions and private wording stay out. Starting a rehearsal turn has the usual model cost. Approval remains separate.

## Release

Apply the additive observatory settings migration before enabling the dashboard. The two new tables are director-readable with writes through the versioned observatory_save function. Enable only the exercises the director wants on each film. Until the migration is available, Ticker and Relationships continue without Observatory controls.
