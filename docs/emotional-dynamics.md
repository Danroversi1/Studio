# Emotional dynamics · Phase 8.6

Open **Daily briefing → Living cast → Review emotional response** for any tracked character. Try the same development with two different people. Pick the rule that fits each person and see whether either would cross their breaking point. The director chooses what actually happened and records a reason.

## One response per character on the open day

- **Reaction to a rule** uses an enabled, effective character rule. A neutral rule requires interpretation. Adjust either axis by 0, ±7 or ±14 for this occasion. Studio never rewrites the rule or assumes the character read a report.
- **Quiet day** starts on day 2. Move a percentage of the remaining distance toward each resting score, rounding the magnitude up. Stress aims a little higher while fears persist. Add the two highest unresolved Fear intensities after fade, divide by 15, round to nearest and cap the addition at 12. A lingering fear can raise stress on a quiet day. Skipped days generate no entries.
- **Trusted exchange** requires a relationship approval today from this character toward a tracked partner. The latest trust must be at least 50 and the pair must have no transfer in that direction today. Move toward the partner’s opening stress by the gap times trust divided by 1,000, rounded and capped at ±10. Using opening scores avoids same-day feedback.

## Temperament and resilience

Choose **Edit temperament and resilience**. Set the resting stress and happiness, recovery percentage, breaking point and a private reason. Save before the first beat or after scoring. Each save keeps a dated version and invalidates earlier previews. Resting targets guide recovery. The opening scores still determine actual scores alongside the ledger. An approved beat retains the targets and threshold used at approval.

Without a profile the targets default to the opening scores, recovery to 20% and breaking point to 60. Breaking points suggest voice and action privately for rehearsal. Existing dialogue generation continues using its usual stress bands. Neither the private note nor the rehearsal cue is sent to a model.

## Approval and correction

Approval recalculates the preview, checks the day and records a generic director change. It preserves starting scores and the separate daily mood. Any existing score entry today blocks a new response. If past changes have taken an axis beyond ±100, review the state history first. Other simulation tools still work after approval, so avoid scoring the same incident again. Withdraw on the open day while the beat is the only score change for this character. A later change locks withdrawal to protect dependent scores. If the day closed or another score was recorded, use a director adjustment. With existing history, adjustments now land on the open day and preserve closed days.

Previews run without row locks. Approval locks and recalculates the response before writing. A successful withdrawal deletes the exact shared score entry after checking its author and both deltas. The private beat keeps the decision, original score details, reason, approver and withdrawal record. This allows a replacement beat on the same day without an extra score in the ledger.

Apply 20261219153008_character_temperaments.sql once, followed by 20261219153100_emotional_dynamics.sql before using the panel. No background jobs or backfill. Verify with tests/unit/dynamics.test.ts and db/test/99zz_emotional_dynamics.sql.

## Daily cast review

From **Daily briefing → Daily cast review**, compare each tracked character’s current scores with a quiet-day preview. On Day 1 the screen shows opening scores. Open an individual name to direct a reaction or trusted exchange. For characters with an approved beat, the cast view shows the latest scores through the open day, including subsequent adjustments. Their individual view keeps the original approval snapshot.

Nothing starts selected. **Select routine recoveries** adds eligible changes that keep stress below the breaking point without increasing stress or decreasing happiness. Tick other changes individually, including a return from above the breaking point. Check the names and give one private reason that applies to everyone selected. Use separate groups for different reasons. The limit is 50 at once.

The director’s approval calls the existing quiet-day calculation for every selected preview in one transaction. A stale, already scored or otherwise invalid entry cancels the entire group. After a connection problem, reload to check the latest approvals before retrying. Each approved beat can still be withdrawn individually under the normal rules. Reviewing or approving a group never advances the clock.

Apply 20261219161000_daily_cast_review.sql after emotional dynamics. It adds two director-only functions. There is no backfill or scheduled job. Verify with db/test/99zz_emotional_review.sql and tests/unit/cast-review.test.ts.

## Society’s mood in Daily cast review

Choose a region and a theme, then a character. Compare the survey with their current scores and an active fear or aspiration. The strongest active concern appears first. Choose another if it fits the scene better. From Day 2 the arrows beside the character show the previous close and current scores. The quiet-day proposals remain in the approval board below.

This is a private director comparison. Choosing a region here is temporary. It assigns no nationality or opinion to a character. The public trend covers months and the character change covers one story day. Studio never subtracts those scores, infers a reaction, or changes a selection, target, concern, prompt or character memory. The director-only approval preview below still contains private fear titles and performance cues.

**Dates and coverage**

- The open day maps to the film’s knowledge timeline, using its Day 1 date or its earliest bubble snapshot. The comparison stops at that date or today in UTC, whichever comes first. A missing date leaves the board usable.
- **Recorded** is when Studio collected the survey value. The survey month and the recording must both fit the cutoff. The 0–10 index compares each eligible indicator with up to ten years of its own history. A direction requires consecutive months. An equal split between improving and worsening indicators reads as mixed.
- **Published** identifies a finding from a dated original release. Daily refreshes overwrite earlier timestamps and values, so Studio also includes six linked releases from October–December 2026 for historical gaps. Each has a survey month and a separate publication date. They supply individual findings only, with no synthetic index.
- A survey month older than 92 days drops out. If nothing qualifies, the panel shows no reading. This is a limited archive. Additions belong in lib/society/releases.ts with a primary link and publication date.

No migration, scheduled task, model call or change to scoring. Coverage lives in tests/unit/society-backdrop.test.ts and tests/unit/cast-context.test.ts.
