# Character reasoning in a saved rehearsal

The scheduler can use the same character reasoning as the director’s comparison desk. Both the daily allowance and permission for this particular schedule must exist. They default to off. Applying the migration never schedules, funds or authorizes anything.

## What happens in a scene

The engine stages an approved encounter and records the visible acts. It decides the change in outlook and any effect on attention before asking for a reading. A delay alone cannot prove that someone broke a promise.

Each participant gets a separate interpretation request. The worker supplies the visible exchange, the observer's current aim, stress, outlook, prior reading and last exchange with this partner. The central person can carry their own distraction into the next encounter. The evening partner sees only what happens in their scene. Someone else’s reading, the reason for a distraction and the director's private frame notes stay out of the request. As in the desk, care is needed when approving the rules and fields for facts and suspicions. They must contain only what that person can know or suspect.

Studio asks for a first-person reading, its cause, a possible next move and a question. The reply must reference a real rule and permitted evidence. A peer can challenge a claim or propose a test. A partner can propose time together or pursue their own plans. Neither can demand a workplace decision. Validation cannot guarantee that a line of fiction is insightful or true to character.

The saved run keeps the accepted reading and its references on the relevant side of the scene. A denied, invalid or failed request leaves that side’s built-in reading in place. Watch distinguishes a proposed move from the following day's plan and from an observed act. The widest gap between perspectives selects a question for the director. It never determines a character's choice.

## The following day

Replaying completed days restores existing replies against matching observers, prior views and observed acts. No earlier day is sent back to the model. A changed frame, changed cast or other continuity break starts without the previous readings. A continuing unframed baseline stays unframed.

Each actor still has one goal. Yesterday's move can shape it if the same concern remains first. A hold, high stress, a competing signal or a new director beat can prevent adoption. Where two moves qualify, prefer a change in the actor's own reading, then the most recent meeting. The plan expires after that day. A pause can prevent a meeting. A proposal alone can trigger one follow-up. Continued conversation needs fresh evidence or a new trigger.

A suggested move is a bounded code. The engine decides if and how it becomes visible. Free text never runs as a command, sets another character's knowledge or approves a story change. The scheduler still covers the two approved 9.2 relationship types. Other pairs remain available in the comparison desk.

## Permissions and spending

- The schedule requires separate authorization tied to film, generation, schedule version and authorizing director. A schedule change invalidates it. There is no funding or permission control in this change.
- Only the scheduled entry point supplies a model adapter. Manual preparation and viewing a saved run cannot draw new readings. The director’s separate experiment retains its own explicit per-request controls.
- The database verifies the active lease, membership, story clock, approvals, initiating concern and budgets. Only a successful reservation releases the observer's approved rules, known facts and suspicions for that request. The worker has no general read access to the rule or frame notes.
- On an ordinary schedule, each attempted side reserves one cent against the same New York daily allowance as the desk. A reservation is distinct from the actual usage charge. Each of the two current meetings has at most two requests. A renewed lease cannot repeat one. A failed attempt retains its reservation. A missing billing receipt stops further requests in that run.
- The run stores the reading on its director-only timeline. It does not store the prompt, raw provider response, full rules or knowledge fields. Private readings can appear in director summaries and in a selected scene’s writing materials.

## Seven scheduled mornings

The optional trial uses a fresh history. A director first reviews the three character rulesets, then approves both the research and home relationships. The two partners need active concerns. The earlier schedule must already be off with a completed run and no work in progress. Its lessons and readings stay in the original history.

Deploy the status migration and both trial migrations in order before deploying the worker. The old worker can still prepare ordinary days but cannot take trial slots. Installing these definitions does not start the experiment. Only the database owner should run `provision_reading_trial` after checking the director's authorization, prior generation and version, participants and approved frame revisions. The migration revokes execution from `PUBLIC`, `anon`, `authenticated` and `service_role`. Keep those revocations in place. Never grant this function to the worker or application. Confirm the saved dates and version in Daily rehearsal. An existing allowance or permission blocks setup.

The window spans seven consecutive New York calendar dates starting the morning after setup. The regular worker runs at 10:17 UTC. Trial claims and reservations require a matching local morning from 4 a.m. up to noon. A quiet, missed, paused or failed morning still counts. Changing either approved frame blocks new trial claims. The usual lease, story day, active concern and monthly budget checks still apply.

One reservation costs one cent of the trial allowance. Two meetings with two sides each allow at most four reservations per morning and 28 across the seven dates. The manual comparison desk has no access to this allowance. There is no manual preparation, retry or fresh start during an active trial. These limits apply to the trial's reading requests. Actual usage is recorded separately.

The first success or failure on the last date closes the unchanged trial. If there is no final result, the window still expires at noon. The next scheduled check closes the unchanged schedule once any active lease ends. It cannot add an eighth morning. **Turn off** ends a trial early. Both paths remove the matching allowance and permission and retain the dates, saved runs and attempt history. A closed trial cannot resume. Use **Start fresh** before enabling a new ordinary schedule.

## How to read the status

Daily rehearsal shows whether the **current schedule** can request character readings. On means eligible meetings can request them. Changing the schedule invalidates permission, and the panel explains that on refresh. The check is read-only. If the status cannot be checked, the panel still shows the saved history.

The morning brief and Watch report **what the selected day used**. On means all readings came from accepted model replies. Mixed shows the counts of model and built-in readings. Off explains why no model reading was used, including a day with no eligible meeting. The daily total counts both sides of every meeting, even if a view stayed the same or a cast filter hides a card. These counts do not measure charges.

New summaries include `morning.characterReadings` with `model`, `builtIn` and `reasons`. Watch keeps the reasons by day, outside the characters’ memories. A new rehearsal history drops the old reasons. Older runs without frames can be identified from the saved seed. Where older summaries lack source details, the saved day reveals which sides had accepted proposals. Missing reasons stay unknown.

After a declined reservation the worker can make one time-limited, read-only status check under its active lease. This checks schedule-wide conditions at that moment. An individual refusal can still have a different cause. The display accepts only known reason codes. The check cannot authorize requests, retry them or expose billing amounts, private rules or error text.

## Verification

The local tests use synthetic actors and injected replies. They compare default and failed paths with the deterministic control, verify exact replay after a JSON round trip and trace a move into the next day's goal and a witnessed act. They also test quiet days, conflicting priorities, an unchanged baseline, packet boundaries and a shared allowance. These tests leave the quality of real model interpretations open for creative review.
