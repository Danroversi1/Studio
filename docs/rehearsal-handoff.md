# From rehearsal to an episode

## Director review

1. In **World → Briefing → Rehearsal**, open **Watch**. Follow one character or the cast. Step through key moments, or choose every day. Open a row to see why someone acted or what they plan, evidence received, changes in stress, directional trust and lessons from encounters.
2. Choose **Add event** to test a fictional event. Describe it and choose the day, participants and impact. Studio suggests a concern and interpretation when the words match a participant’s active stakes. Keep it, edit it or select general pressure. An ambiguous match stays open. You can add a short connection in your own words. The picker shows any linked stake and commitment. Select **Save and rehearse**. Watch opens on the event day. **Differences only** compares this run with the same cast, sources, learning and society settings with all director events removed. Remove individual beats to test each contribution.
3. Under **Story choices**, choose a path. Even an event that causes no encounter is selectable. Add direction and continuity notes. **Prepare writer’s packet** gathers the current run, all active director beats, named reactions, selected observations, latest script and board references for Episodes 01–03, series synopsis and up to 20 confirmed decisions. Check the reference warnings and private character information before copying. A changed rehearsal needs a fresh path selection.
4. Copy the packet into the writing chat. Review the 60-second Fountain draft and JSON shot list against the opening episodes. Check character knowledge at each moment, distinct voices, visible consequences, matching shot IDs, dialogue, timing and ending. Flag invention and unresolved continuity before saving.
5. Open **Script desk** from the packet or **Add Fountain episode**. Paste the new Fountain block alone. Review Pages and save a submitted revision. This view skips automatic planning, cast scans and dialogue drafting. If another writer saved or approval changed, review the latest revision first.
6. In **Storyboards → Paste shot list**, paste the JSON, preview the cut and create a proposal storyboard. A new title creates a new 9:16 sequence. Each proposal starts at revision 1. A continuous draft can be previewed at other lengths. Studio shows the exact seconds to add or trim. The saved cut must cover exactly 60 seconds without gaps or overlaps. Existing boards and approvals stay intact. These two saves are independent.

## What the rehearsal changes

- Studio saves fictional events and their private readings for this project and rehearsal opening day. Reloading replays them against the current cast and available inputs. Removing a beat changes the saved list. Older opening days are separate. Up to ten recent sets can be inspected at the bottom of the page. The clock, approved scores, world events and news feeds stay unchanged.
- The words describe the premise. The director links the premise to one active concern per participant. A reading is a hypothesis, never proof of guilt or a learned fact. The linked concern takes priority on that day. Attention rises by 5, 10 or 15 points up to 15, then decays as usual. Later days return to ordinary competition between concerns. At a breaking point a character still holds back.
- The same event can have different meanings. A person who suspects their own involvement checks the record. A person facing a threat to an ambition presses for a decision. A threat to a fear prompts a second opinion. The writer sees the connections and underlying commitments, while each simulated character receives only their own reading.
- General pressure retains the World scale. Gentle, moderate and strong add 7, 14 or 21 stress points and change happiness by 0, −7 or −14. Personal responsibility lowers happiness one step further. Doubt leaves happiness alone. Opportunity adds one less step of stress and increases happiness. The picker previews these changes. The engine bounds the result.
- An event with an inactive participant, faded concern or occupied opening score stays visible for removal and is excluded from replay. A stale tab must reload before editing or preparing a new packet. In the interactive 30-day rehearsal, path selection, experimental controls, packet edits and the exact run output are temporary. Copy the finished packet before leaving.
- One event per person per day replaces that person’s regular cue or recovery. An already scored opening day is protected. Shared exposure alone establishes neither a conversation nor a lesson. A plan can stay a plan.

## Daily rehearsal

In **World → Briefing → Rehearsal**, a director can turn on daily rehearsals for one film. The default is off. The daily job is scheduled for 10:17 UTC. **Prepare now** uses the same UTC date and cannot advance a completed day twice. It’s independent of the optional paid world simulation. Pausing the world also pauses preparation. Turning preparation off preserves lessons. **Start fresh** starts a new history on the film’s open day and preserves the old runs for inspection.

- [Scheduled character readings](scheduled-readings.md) require separate permission for the current schedule and an explicit daily allowance. Otherwise the rehearsal uses built-in readings.
- The first run starts on the film’s open day. Each successful run advances one private day. A missed morning leaves the cast on the last completed day. Studio never closes a story day, writes dialogue, promotes events or approves a score in this job.
- Each run records the inputs available to individual characters, including report versions, the current day’s playable director events and the completed timeline. Studio reconstructs each person’s memory from the elapsed days with learning on, then plays one more day. Pending replies arrive only on delivery. It never uses a forecast, unselected experiment, generated summary or future event as prior evidence.
- **Recent lessons carried in** shows up to three recent entries per person alongside the new observations. Use **Watch saved run** in the 12 most recent attempts for the recorded actions, stress and changes of trust. Select a path or follow an individual, even on a quiet day. The packet combines the dated observations with current Studio references. Choosing a writing path has no effect on future daily runs.
- To influence the next run, save an event for the next private day shown on the panel. The existing picker covers 30 days from the film’s open day. The private timeline can continue beyond that range. Added events never rewrite completed days. When the film advances, earlier event sets remain in history. A future beat from an earlier opening must be chosen again in the new opening to play there.
- Studio starts with fresh perspectives if the approved cast or their starting state changes, the story clock jumps past the next private day, the coverage anchor changes, or a previously played event is removed from the current opening. The recap explains the restart. Natural concern decay and a normal change of opening preserve compatible history.

## Morning review

Start with **What changed overnight** above the schedule controls or at the top of a saved run. Check who changed their approach and what each person learned. The director event column lists only the people who received each fictional beat that day. The first day is labelled **Opening rehearsal**. After a gap, the heading is **Since the last run**.

Use **Watch day** to inspect the evidence. **Choose this scene** selects the highlighted encounter on the displayed day, even if the characters met before. A quiet day can offer a question for the director without inventing a conversation. Review the choice, then prepare the packet when ready.

## Preview verification before enabling Emergence

Use a preview with its own migrated database and one test film. Keep production rehearsals off. The route processes every enabled film in the connected database. Verify the preview project reference before enabling the test film. Never copy production database credentials into a preview.

**Setup needed** means this deployment is missing the scheduler credential or the database configuration for the worker. The director can still turn off an existing schedule. Manual preparation on an already enabled film can work without the scheduler credential. The panel checks for required settings only. It cannot verify their validity or prove a job has run.

1. Configure the preview's Supabase URL, publishable key and server-only service role. Set a separate random `CRON_SECRET` for this deployment. Redeploy and refresh the panel. Keep credentials out of messages, screenshots and logs.
2. After Dan approves the isolated test, record the open story day. Enable only the test film. Use **Prepare now** with two characters whose expectations differ. Save a fictional director event for private day two. Record the baseline run ID and its UTC date.
3. On a later UTC date, send an authenticated `GET /api/cron/rehearsal` to the preview using its scheduler credential. Record the commit, UTC time, HTTP status and counts. Expect one completion and no failures. Repeat once and expect one skip with no new completion. A successful response with zero completions on the first call does not demonstrate an overnight run.
4. As director, confirm the new run links to the baseline and Watch shows the carried lesson and the participants who received the event. Choose the scene and check the packet. Verify the approved day is unchanged and a non-director cannot open the run. Turn the test film off and show Dan the saved Watch view.

## Rollout checklist

- [x] Review the separate upload and duration fix.
- [x] Verify the small-image relay on 14 original illustrations and a direct 5,284,116-byte PNG upload. All stored checksums matched.
- [x] Integrate the rehearsal engine from #41. The separate character perspectives migration from #31 remains outside this release.
- [x] Build Watch, saved director events, per-character readings and packet preparation.
- [x] Build Fountain append, shot preview, timing guidance and proposal-only storyboard imports.
- [x] Apply the three #43 migrations for storyboard import, screenplay append and rehearsal beats.
- [x] Verify the signed-in Script desk and three 60-second boards. Confirm the 14 illustrations render in the Episode 03 print view.
- [ ] Test new episode and storyboard submissions on an isolated preview database.
- [x] Build private daily scheduling with learning on, saved runs, duplicate protection, failure status, retry and reset.
- [x] Carry dated lessons and pending replies across mornings. Test withdrawal, observer isolation, source cutoffs, natural decay and the day 30 boundary.
- [x] Show earlier event sets, suggest editable readings from event text and prepare a packet from a saved run.
- [x] Merge #42, #41, #43 and #44 in order. Apply `20261221223000_daily_rehearsal.sql` and publish the combined build. Verify zero enabled schedules at rollout.
- [ ] Verify the scheduler credential and service role on the target deployment before activation. The rehearsal route rejects requests without its configured secret.
- [x] Restore #43’s live market actions and isolate scheduled market reads. All 256 local comparisons match.
- [x] Put the overnight changes, delivered events and one scene question first. Verify a local two-day rehearsal over HTTP with disposable PostgreSQL and review the Watch screen.
- [ ] Verify a real preview cron invocation and capture the next morning’s Watch screen for Dan. The enabling director must retain approval rights. If that person loses access, a current director can switch preparation off and back on.
- [ ] Enable Emergence when Dan is ready. Paid episode writing, model comparisons and artwork-to-video remain on hold.

The cron reports only counts. Failed attempts can be retried, and an interrupted worker’s lease expires after ten minutes. Each saved snapshot includes elapsed history, so review storage and runtime as rehearsals grow.
