# Route learning in daily rehearsal

**Off by default for every film.** A director can stage a preference in Daily rehearsal for the next fresh rehearsal. The panel separates the current generation from the next. Saving this preference never starts or restarts a run, changes a schedule, grants reading permission or changes an allowance. Enabling the feature by itself cannot produce a single model reading. Deployment, production migration, film activation and paid reading authorization are separate decisions.

## What changes for a character

A validated next move remains the starting choice. Someone can try a new approach even if their first choice has become a habit. For two alternatives already tried with this partner on this concern, the character can choose the other one when earlier outcomes put it strictly ahead. A hold or decision to make separate plans is protected. Only a previously validated and actually performed move can replace a new proposal. Removing the outcome adjustments must return the decision to the current proposal, including ties. Habit alone cannot take over.

For example, the synthetic tests give Sam a vague answer after a request for a date. Later Sam tries proposing a time. When another reading suggests asking again, the two moves have equal witnessed counts. The setback favors the proposal. With learning disabled, or with a concrete first answer, Sam asks again. In a separate test Lee offers to rearrange plans, hears another question later and changes a subsequent reply. Both cases reach the performed scene on Watch. These are implementation tests. The [v3 control scan](emergence-outcomes.md) did not establish a benefit for the Emergence cast.

## Evidence and limits

- The normal agenda, partner, stress, holds, events, incoming messages and encounter rules still run. The offline return windows are absent. If a proposed action never plays, it earns neither a vote nor a lesson.
- Count a performed code once per actor, partner, concern, role, frame and day. Only earlier observations can affect a choice. Apply the v3 weights and caps, with a trailing 30-day cap for long histories. Counts use the current rehearsal history. Never read private text or reconstruct verbs from fallback lines.
- A visitor sees the performed answer. A responder can observe a later linked return in the same relationship. An intervening uncoded encounter closes that link. No daily timeout is inferred from an empty calendar. The offline silence test has an explicit reply window that daily rehearsal lacks.
- When the responder has several active concerns the winning concern must already name the partner. An ambiguous answer remains visible to the visitor, but owns no prior, reward, commitment or booking for its speaker. The director may therefore see fewer credited replies for characters with complex agendas.
- A specific time offered is worth zero. A vague answer or deferral is a setback. Two concrete plans played in the same home encounter reserve the following evening. The reservation appears as a plan on Watch. For this simulation a fresh matching plan from each participant commits them to use that reserved slot. A fresh choice to pursue separate plans can cancel it.
- At the end of the due day, after ordinary events and exchanges, the engine can stage a separate attendance or cancellation scene. Both participants need matching, current decisions and unblocked agendas below the strain margin. A conflict, missing reading or another scene involving either person leaves fulfillment unknown. Positive credit requires two attendance actions in that scene. A delivered cancellation gets negative credit. This is a fictional scheduling assumption, with no effects on real calendars or director events.
- No additional reading is requested for the settlement scene. Watch and the morning summary distinguish planned moves, actions and observed results. Replaying a saved history rebuilds the preferences from validated readings and actual actions. Saved notes are display data only. Earlier calls are never repeated.

## Permissions and rollout

The proposed migration adds a film setting, a security-invoker view and a versioned director save function. Missing rows mean off. Signed-in directors can read the setting and use the function. The service role has read access only. Stale schedule or policy versions fail. Repeated edits cannot change the current generation, even before its first run. Disabling and re-enabling the same generation does not opt in. The parent seed also pins the choice through automatic profile restarts. A fresh generation starts with no route memory. Older results keep their original behavior.

For the seven-morning trial, enable route learning before the trial is provisioned if the director wants to include it. Each rehearsal keeps its original setting throughout that generation.

An unavailable, failed or malformed policy read logs a fixed warning without provider details. A fresh rehearsal defaults to off. An existing rehearsal retains the setting pinned by its parent. The panel keeps schedule and history available if the policy read fails, and uses the saved setting for the current generation after recovery. All required inputs retain their existing error handling.

## Review

Run the unit tests with synthetic, local readings. No database or provider key is needed for these tests.

```sh
node --import tsx --test tests/unit/daily-route-learning.test.ts tests/unit/film-route-setting.test.ts tests/unit/route-watch.test.ts tests/unit/scheduled-readings.test.ts
```

The permission and generation tests are in db/test/99zz_rehearsal_route_settings.sql. The repository database suite recreates a test database and belongs only on a throwaway local instance.

## Rules for new opted-in histories (version 2)

Only an opted-in fresh start picks up version 2. A parent pins both the switch and the rule version, including across a profile restart. An older active history with no version keeps the original two-proposal and two-reading rules described above. No migration, new trial, extra reading or change to a film setting is needed to ship this code.

- **Answering a suggestion.** When a home visitor asks or offers and the other person proposes a time, the visitor has a closing turn. The existing v8 choices let them accept or leave the offer open. Strain, a conflicting separate plan or unavailability can prevent acceptance. A mutually chosen time is still eligible. Acceptance makes a reservation and earns no credit.
- **Keeping a date.** The v9 rule gives each person a choice on the due day even when work wins their agenda. The booking identifies the other person. No one needs a new model reading to attend. They can agree to move an evening once. A second conflict can lead to a delivered cancellation. Attendance by both earns credit. A delivered cancellation costs both original choices. A pause, a missing participant, blocked delivery or a declined move supplies no evidence that they attended or cancelled. Watch and the morning summary distinguish each stage. The rule gives no penalty for having to ask again and introduces no new way to initiate a conversation.
- **Finishing a check.** Only a witnessed verification of an evaluation report qualifies for closure. A usable result delivered to the requester frees that person's agenda the following day, whether the answers match or differ. The underlying concern and its effects on mood remain. A later cue, a linked director event or mail about the concern can put it back on the agenda. A declined slot, incomplete comparison, proposal alone or someone else's result cannot close it. The offline v11 assumption that a spoken suggestion files a request is excluded.

All of these decisions remain private rehearsal fiction. The evidence rules are assumptions available for director review. None of the changes authorizes a story event or changes the approved clock.
