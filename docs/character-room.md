# Character rehearsal and story development

## First rehearsal

Apply the additive migration `20261218152500_character_room.sql` in the preview database. Use the existing Studio server configuration, project roles and AI budget. No new keys or scheduled jobs. Open a character and select **Explore character**.

1. Add a commitment in the character's public words. Give it a priority. Private wording guides subtext. The underlying need is visible to project editors and stays out of the prompt.
2. Add a stake to that commitment. Describe one possible future, how strongly the character wants or fears it, and why.
3. Try the same dilemma in Interview and Diary. Each turn uses one model request. Changing day, closing the room or switching modes clears conversational context. Studio retains the run log. Only the last four exchanges are sent back.
4. Use **Why this line?** to inspect model-selected references, possible invention and tension. These are suggestions. A cited reference cannot establish that the entire answer is true.
5. Review one line. Edit the exact wording before approval. Save a lie as Deception, a voice sample as Expression or an inconsistent action as Exception. Only Transformation replaces an existing commitment. The original stays visible on earlier days. What if has no promotion button.
6. Compare the arc before and after the decision. Record an audience reveal separately. Try drafting a scene before and after the reveal. The audience note should never appear in the character brief.

## Boundaries and verification

Editors can rehearse. Canonical approval requires the director's creative permission and commit access. Directors can withdraw a mistaken record under **Correct an approved record**. A reason is required. Withdrawal removes the entry from all days in fresh rehearsals and new scene requests. Existing drafts, the original entry, author, withdrawal time, director and reason remain stored. Withdraw dependent records first. To correct the wording, add a new dated record. They inform new scene proposals with a story date mapped to the simulation calendar. They do not edit the screenplay, profile or simulation scores. The room uses the current profile on the open day. Earlier days retain voice, backstory, desires, fears, beliefs and expertise alongside dated discoveries, briefings, approved entries and reconstructed state. Keep later developments out of those shared identity fields. Undated knowledge, misbeliefs, secrets and relationships apply only on the current day. Scene drafting retains the existing profile and research rules. The initial audience view shows manual notes by story day. The initial dialogue check compares cited research IDs against the speaker’s brief. Review dated Revelations, Deceptions and screen order manually. Existing reaction rules remain independent of commitments and stakes.

History views read up to 999 rows per stream and fail closed at the limit. Prompts use up to 35 recent dated entries plus commitments. Scene history is capped at 4,000 characters per character. Use synthetic data to test changes. Run the unit tests, production build and database suite on a disposable database. To roll back the interface, revert the application commit and retain approved history.

## Next increments to test with the director

| Question | Smallest useful addition | Acceptance check |
|---|---|---|
| What did the audience learn first? | Link reveals to edit order as well as story day. Link replacement notes to withdrawn entries. | A flashback can reveal something late without teaching a character early. |
| What did an interaction cost? | Extend Connections with directed trust, respect, affection and resentment. | A change in one direction leaves the other untouched. |
| How does a real event change expectations? | Shared daily series with project subscriptions, explicit resolution criteria and reviewed stake matches. Group news and price movement in one appraisal. | An announcement never resolves a stake requiring actual achievement. A duplicate story creates no second impulse. |
| How long does pressure last? | Replay code-based decay toward personal baselines, unresolved concerns and contact-limited propagation. | Quiet days reduce a transient reaction while a pending deadline remains. |
| Would a different choice matter? | Save a fork of a dated take and compare consequences before importing selected changes. | The original timeline replays identically after a fork. |
| Does the performance survive the cut? | Compare a short sequence using versioned character sheets, scene lighting, rough compositions and expression edits. | Score identity, blocking and cost per approved frame. Keep lens and lighting suggestions overridable. |

Keep equity ingestion deferred pending data rights and cost checks. Keep publishing separate from simulation. Use observation timestamps and flag unknown ordering when only daily data exists. Never let a live refresh change an approved story day.

## Scene seeds

Open **Explore character → Scene seeds**. Pick a story day and use automatic selection or choose two specific commitments. On a first visit, a saved profile with at least two usable fields can supply the motives. Profile interpretations remain tentative. Only a separately approved record can establish a new commitment.

Use an earlier discovery, briefing, revelation or exception, or write a hypothetical trigger. For example, try “The committee asks for a signature before the final safety report arrives.” Without a prompt the room uses the latest eligible item, or imagines a situation if none exists. Headlines and odds entered here are hypotheses. There is no automatic market feed in this release.

**Find a dilemma** uses one budgeted What if request. Each path shows the action, its cost and one supporting record. The source link identifies supplied material. The interpretation and the scene are inventions. The model can report that it found no useful conflict. Automatic selection considers up to ten ranked commitments with five recent stakes each, their private wording, and selected profile fields. Explicit selection limits evidence to the two chosen commitments, their private wording and linked stakes. Audience notes and underlying needs stay outside the prompt.

**Rehearse A** and **Rehearse B** each load an editable cue and clear the previous conversation. Each send uses one regular rehearsal request. The first answer to each cue appears alongside its choice for comparison within this session. Changing the day or room history, replacing or dismissing the seed, or closing the room clears the comparison. A separate director approval is required to promote any line. Existing log and billing records remain.

**Suggested reaction rule** lets you edit a proposal before adding it to the existing unsaved rules. Check the whole draft and choose **Save rules** to apply changes from the next day. Dismissing a scene does not undo rules you deliberately staged. Untracked roles without an editable rules box can copy the suggestion.

No new database migration or background job is required after the character room migration.
