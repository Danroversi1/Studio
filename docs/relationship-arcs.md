# Rehearse a relationship

From Connections, choose **Rehearse a relationship**. Select two characters in speaking order, open the pair and choose a story day.

1. Set each starting view independently. A director enters trust, respect, affection and resentment from 0 to 100 and gives a reason. Unset means unknown. A pair can rehearse without scores.
2. Enter a cue both characters can observe. For example, the committee wants a signature and the safety report is still missing. Keep secrets out of this shared cue.
3. Let each character speak in turn. Each click uses the film's AI budget. Studio rebuilds that speaker's dated brief and shares up to six preceding lines. The partner's private brief and suggested changes stay out of that exchange.
4. Expand the latest response to inspect references and proposed changes. To review a change, the responding character needs a starting view. A director can edit the scores and reason. Stress defaults to zero. Only a tracked character responding on the open day can receive a signed adjustment of up to ten points.
5. Approval records one direction and clears the take. The lines remain in the run log and do not enter the screenplay. No stress spreads automatically. A new dialogue draft can use approved scores as subtext from their story day onward.

Use a new dated entry to correct scores. The latest approval on a day wins. Earlier days remain intact. Correcting scores does not reverse a separate simulation adjustment. Reload if another director has changed the same view.

## Rollout

Apply 20261218175000_relationship_arcs.sql after review and before testing the new page against a shared database. It adds a table, read policy and approval function. No starting views are seeded. Test both directions with a disposable pair before recording story changes. Verify the day filter, the zero stress default and the resulting dialogue context.
