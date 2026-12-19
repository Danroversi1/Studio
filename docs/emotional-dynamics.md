# Emotional dynamics · Phase 8.6

Open **Daily briefing → Living cast → Review emotional response** for any tracked character. Try the same development with two different people. Pick the rule that fits each person and see whether either would cross their breaking point. The director chooses what actually happened and records a reason.

## One response per character on the open day

- **Reaction to a rule** uses an enabled, effective character rule. A neutral rule requires interpretation. Adjust either axis by 0, ±7 or ±14 for this occasion. Studio never rewrites the rule or assumes the character read a report.
- **Quiet day** starts on day 2. Move a percentage of the remaining distance toward each starting score, rounding the magnitude up. Stress aims a little higher while fears persist. Add the two highest unresolved Fear intensities after fade, divide by 15, round to nearest and cap the addition at 12. A lingering fear can raise stress on a quiet day. Skipped days generate no entries.
- **Trusted exchange** requires a relationship approval today from this character toward a tracked partner. The latest trust must be at least 50 and the pair must have no transfer in that direction today. Move toward the partner’s opening stress by the gap times trust divided by 1,000, rounded and capped at ±10. Using opening scores avoids same-day feedback.

Recovery starts at 20% and breaking point at 60. Adjust either per character. Settings persist with an approved nonzero response. Breaking points suggest voice and action privately for rehearsal. Existing dialogue generation continues using its usual stress bands. Neither the private note nor the rehearsal cue is sent to a model.

## Approval and correction

Approval recalculates the preview, checks the day and records a generic director change. It preserves starting scores and the separate daily mood. Any existing score entry today blocks a new response. If past changes have taken an axis beyond ±100, review the state history first. Other simulation tools still work after approval, so avoid scoring the same incident again. Withdraw on the open day to remove only that change and keep a private audit record. After closing, use a director adjustment.

Apply migration 20261219050000_emotional_dynamics.sql before using the panel. No background jobs or backfill. Verify with tests/unit/dynamics.test.ts and db/test/99zz_emotional_dynamics.sql.
