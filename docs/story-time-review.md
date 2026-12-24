# Story Time · Engineering review

**Local candidate · December 23, 2026**
The original design in story-time-integration.md describes v12b. This document records what has now been implemented. The approved story clock, automation and production records have not been changed.

## 10.1 · Three clocks

The proposed migration in supabase/migrations/20261223100000_story_time.sql introduces an append-only history with per-project branch revisions and a server-issued record timestamp. A fact starts at a story day and beat. A specific character needs a matching receipt before that fact can appear in their view. Permission is a separate, dated, channel-specific event. Later corrections must be new records. The director-only story_time_as_of read applies the story, branch, record-time and revision bounds. Direct table access and ordinary writes are denied. Earlier permissions should be read at the exact requested cutoff from SQL. The API returns only the last state per channel, so a later snapshot cannot reconstruct a superseded grant.

At installation the migration projects existing approved event titles as of that installation, with no private notes or fictional readership. Subsequent approvals are captured at day end because these events lack within-day timing. A validated new completed-run observation has a separate private branch tied to the run ID. Only an observation matching its recipient, a witnessed earlier action and the same saved history is recorded. No historical private runs are imported. This projection is narrower than everything the original engine knows. An empty receipt list is possible and never implies public knowledge.

Daily rehearsal still reconstructs private state from the saved parent and its frozen input stream. Its new checks validate parent age, branch, actor, source timing, uniqueness and report editions before replay. It carries the edition's record date instead of relying solely on the date printed on a report. Earlier saved reports with no archive stamp retain their original status and are explicitly qualified in the director trace. A later import cannot be backdated for a new scheduled choice.

The new ledger is not yet a universal replacement for every existing simulation data source. Other integrations, including existing third-party source histories, remain in their original stores. The new reader enforces cutoffs for structured records. It cannot infer anachronisms from unstructured human prose.

## 10.2 · Director surfaces

The rehearsal page can show a separate approved timeline through the film's closed day. Watch, morning summaries and writer packets show their story day and branch. A selected person's trace is filtered by character ID, even when names collide. It distinguishes a source from a private assumption, a plan from an action and an observed consequence from a conclusion. A source tag establishes provenance only. A newspaper report may still be wrong. A saved run uses its own receipts. The writing packet labels today's draft and board extracts as editorial references that may postdate the run. It excludes later simulated follow-ups beyond the saved horizon. A missing RPC leaves the film timeline unavailable and does not break saved run review.

## 10.3 · Historical case

See [public chronology](../benchmarks/rollback-case.md). The nine daily packets reconstruct availability within the chosen records. The actual archive was created later. No attempt is made to backdate ingestion, infer private employee knowledge or score an unobserved private decision. The one naive prior-state forecast missed. No real holdout was opened or used to tune the experiment.

## 10.4 and v13 · Intuition

See [the role comparison](emergence-intuition.md). The new module reads only personal, dated situations with matching outcome receipts in the same domain. It scores similarities over coded features, then returns a signal with an independent director audit. Only the signal enters the choice. No prompt, third-party ML service, new public action or change to live policy is involved. The study uses hypothetical feedback and an explicitly named fictional parent. These examples must never be loaded as approved history. There is no live inference of feature labels from dialogue yet. A production policy will require validated first-person observations with role-appropriate outcome tags. Missing feedback means abstention.

## Verification

Local TypeScript checking, 1,420 unit tests, the Next production build and 56 isolated PostgreSQL test files passed. The SQL suite includes 42 new assertions. Static rendering tests cover source labels, witness filtering, dates and warnings. The standalone director page was checked for every character, scenario and condition through the DOM event handlers in a test harness. There was no installed browser binary for a final interactive visual inspection. No service deployment, merge into main, production database change, schedule operation or paid inference was performed.
