# Trial 07 · Do people still send an early update after being pressed?

Offline rehearsal, separate from the archived trials. This protocol is fixed before inspecting the new outcomes. No provider, persistent character edits or new director form. All cast details and specific opening decisions stay in a private input.

## Opening

- Require exact replay of the previous acknowledgment study, including its paired and original controls. Start a fresh copy of the cast. Assign only the approved sender’s two directed trust ratings. Leave respect and reverse views unset. A directed relationship can introduce meetings. Check the original evidence, witness links, questions and preflight before reusing any previous action lesson. Flag changes to the opening. Repeat with both contacts unrated as a separate sensitivity check.
- Keep the same calendar, cast order, news, first comparison, earlier action preferences and private interpretations. For the new primary use the first reserved follow-up edition (index 0) at high pressure. Also run every reserved edition 0–9, at ordinary and high sender pressure. The second lab opportunity is fictional. The reader, action and recipient are never forced. Use the existing after-send stress intervention. A comparison must survive the usual recovery, delivery, witness, decision and draw checks. Keep all exclusions. These editions share the opening.

## Rule

1. Only a reader who actually stops work to check can acknowledge. Keep the science decision intact. Unknown communication habits supply no evidence of a decision and do not fall back to urgency. No observer sees private reasoning.
2. Two qualitative directions have deliberately simple, symmetric rehearsal probabilities. A reader who tends to wait for evidence sends an early update on 2 of 6 equal intervals. A reader who tends to keep people informed sends on 4 of 6. These are assumptions, not fitted frequencies. The same person can do either. Do not infer this habit from the current scientific tactic, pressure level, news or message urgency.
3. An earlier delivered demand from this sender, on a different request, reduces the chance by one interval for this rehearsal. Repeated demands cannot stack. Keep this effect separate from the existing effect on asking for further evidence. Use only closed days on the reader’s side. A demand says nothing about motive.
4. Use one independent FNV-1a draw over the JSON array [“communication-v1”, retest calendar, request ID, sender ID, reader ID]. Compare the unsigned fraction to the threshold. Exclude ratings, order, mode, pressure and private state from the draw. No rerolls or seed search.

## Controls and pass criteria

- Compare pressure influence enabled and suppressed **at the acknowledgment decision only**. Keep every demand delivered, all other relationship learning, action learning, lab conditions and draws. Include a separate full relationship-memory-off arm. Report who received the second comparison in each. Do not credit any effect to memory by comparing different openings or different stress conditions.
- Require the same previous history, actual return to the first reader, same reader decision and day, identical outgoing opportunity, habit and draw. Distinguish no pressure, no repeat, no help, missing habit and mismatched pairs. Count a changed communication choice only when one actually sends and the other stays quiet. Do not count a change of odds. In a changed pair, withhold just that second update in the sending arm and require the entire path to match the quiet arm after omitting the private communication trace on that decision.
- Record actual delivery, the sender’s subsequent silence reading, strain, follow-up and its arrival. A visible story cost needs a different subsequent act witnessed by the other person. A new feeling alone is a partial result. A change in trust requires separate evidence. Report the primary even if the only difference is in a secondary edition. No change to rules or inputs after observing results.

## Reproduce locally

Use `node --import tsx scripts/communication-trial.ts < private-input.json`. Keep both input and output outside the repository. Input carries the previous `parent`, `output`, `paired` and `acknowledgment` objects, plus `setup`. Preserve the original key order. Add `communication` from an existing comparison to verify it too. A mismatch stops the script without printing any private input.

Setup is a private rehearsal decision. Use the original zero-based cast position for `sender`. Supply two `contacts`, each with a distinct cast position in `person`, an integer `trust` from 0 through 100 and a communication `habit` of `check_first` or `update_early`. The setup is part of the replay fingerprint. Never use a subsequent outcome as opening evidence.

In a row, `suppressed` retains the prior pressure but removes its influence only on the acknowledgment. `active` includes that influence. `memoryOff` removes relationship learning altogether. `verdict` compares the first two. `vsMemoryOff` compares the sender’s second choice with relationship memory disabled. The latter cannot establish why a reader changed their response. Stress and relief are daily totals. Each outcome belongs to one simulated history. The first exchange repeats across editions.
