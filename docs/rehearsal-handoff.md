# From rehearsal to an episode

## Director review

1. In **World → Briefing → Rehearsal**, open **Watch**. Follow one character or the cast. Step through key moments, or choose every day. Open a row to see why someone acted or what they plan, evidence received, changes in stress, directional trust and lessons from encounters.
2. Choose **Add event** to test a fictional event. Describe it and choose the day, participants and impact. For each person, choose general pressure or a specific concern, reading and optional connection. The picker shows any linked stake and commitment. Select **Save and rehearse**. Watch opens on the event day. **Differences only** compares this run with the same cast, sources, learning and society settings with all director events removed. Remove individual beats to test each contribution.
3. Under **Story choices**, choose a path. Even an event that causes no encounter is selectable. Add direction and continuity notes. **Prepare writer’s packet** gathers the current run, all active director beats, named reactions, selected observations, latest script and board references for Episodes 01–03, series synopsis and up to 20 confirmed decisions. Check the reference warnings and private character information before copying. A changed rehearsal needs a fresh path selection.
4. Copy the packet into the writing chat. Review the 60-second Fountain draft and JSON shot list against the opening episodes. Check character knowledge at each moment, distinct voices, visible consequences, matching shot IDs, dialogue, timing and ending. Flag invention and unresolved continuity before saving.
5. Open **Script desk** from the packet or **Add Fountain episode**. Paste the new Fountain block alone. Review Pages and save a submitted revision. This view skips automatic planning, cast scans and dialogue drafting. If another writer saved or approval changed, review the latest revision first.
6. In **Storyboards → Paste shot list**, paste the JSON, preview the cut and create a proposal storyboard. A new title creates a new 9:16 sequence. Each proposal starts at revision 1. A continuous draft can be previewed at other lengths. Studio shows the exact seconds to add or trim. The saved cut must cover exactly 60 seconds without gaps or overlaps. Existing boards and approvals stay intact. These two saves are independent.

## What the rehearsal changes

- Studio saves fictional events and their private readings for this project and rehearsal opening day. Reloading replays them against the current cast and available inputs. Removing a beat changes the saved list. Older opening days are separate. Up to ten recent sets can be inspected at the bottom of the page. The clock, approved scores, world events and news feeds stay unchanged.
- The words describe the premise. The director links the premise to one active concern per participant. A reading is a hypothesis, never proof of guilt or a learned fact. The linked concern takes priority on that day. Attention rises by 5, 10 or 15 points up to 15, then decays as usual. Later days return to ordinary competition between concerns. At a breaking point a character still holds back.
- The same event can have different meanings. A person who suspects their own involvement checks the record. A person facing a threat to an ambition presses for a decision. A threat to a fear prompts a second opinion. The writer sees the connections and underlying commitments, while each simulated character receives only their own reading.
- General pressure retains the World scale. Gentle, moderate and strong add 7, 14 or 21 stress points and change happiness by 0, −7 or −14. Personal responsibility lowers happiness one step further. Doubt leaves happiness alone. Opportunity adds one less step of stress and increases happiness. The picker previews these changes. The engine bounds the result.
- An event with an inactive participant, faded concern or occupied opening score stays visible for removal and is excluded from replay. A stale tab must reload before editing or preparing a new packet. Path selection, experimental controls, packet edits and the exact run output are temporary. Copy the finished packet before leaving.
- One event per person per day replaces that person’s regular cue or recovery. An already scored opening day is protected. Shared exposure alone establishes neither a conversation nor a lesson. A plan can stay a plan.

## Rollout checklist

- [x] Review the separate upload and duration fix.
- [ ] Confirm direct storage access and the small-image fallback on the deployed origin.
- [ ] Integrate the rehearsal engine from #41. Review the separate character perspectives migration from #31 if needed for that feature.
- [x] Build Watch, saved director events, per-character readings and packet preparation.
- [x] Build Fountain append, shot preview, timing guidance and proposal-only storyboard imports.
- [ ] Review and apply all three migrations before rollout. In timestamp order these add storyboard import, screenplay append and rehearsal beats. Only directors can read or change rehearsal events. The two return forms retain existing editor permissions. Test the signed-in workflow on a preview database.
- [ ] Schedule private, repeatable rehearsal preparation with learning on. Record the story day and input snapshot, prevent duplicate runs and show the latest run and any failure in Studio.
- [ ] Carry lessons into tomorrow’s run. Persist dated, observer-specific learning with its evidence, replay from the correct cutoff and test withdrawal, retries and isolation of unchosen branches. Keep hypothetical rehearsal history separate from approved story events.

The last two items are follow-up work. Current learning is within a run. This change does not enable daily preparation, model tests, paid episode writing or video generation.
