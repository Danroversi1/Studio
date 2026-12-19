# Market library and character stakes

## Follow a contract

In the destination film open **Ticker → Open market library**. Directors see local prediction markets and active subscriptions from other films they direct. Search by name, question, contract reference or provider. A provider and contract reference identify one entry, with the local subscription taking precedence. A locally paused subscription can be resumed on the Ticker board.

**Follow in this film** asks the existing Ticker to look up the public contract again, apply its normal eligibility checks and start an independent subscription. It counts toward the film’s 40 numbers and uses the existing daily refresh. Each film stores its own readings. This duplicates provider reads when two films follow the same contract. No posts, credentials, private notes or character data move between films.

## Decide what a price means

Choose an approved character stake. Shared words rank candidates for review. An undated stake can still match a market with a deadline. Studio warns when both sides contain numbers and those numbers differ, or when only one side describes an announcement. Warnings break ties without erasing shared words. Open the source and verify the actor, deadline and exact settlement criteria. A provider link may lead to a series or event, so check the contract reference. Similar wording cannot establish equivalence.

- Choose **Yes** if settlement at Yes means the future happens.
- Choose **No** if settlement at No means the future happens.
- Choose **Related context only** if the contract is an indirect signal. For example, announcing AGI and actually achieving it can be different events.

A character who fears an outcome still uses Yes if Yes means it occurs. Desirability belongs to the character. A director must explicitly approve each link. Select the same stake and choose **Approve replacement** to correct its meaning in one step. **Unlink** ends a link on the open story day. Earlier days keep their previous approvals subject to the contract and stake checks below. Only the last decision on a given day applies that day. **Approval history** shows the latest 50 ended approvals for that market, including same-day corrections. Pauses, withdrawals and changes to the question or end date suppress the annotation. Check the source for other changes in settlement terms. Review and replace stale links as needed. An outdated editor cannot overwrite or remove a newer approval.

## Rehearse

In **Connections → Relationships**, open the pair, browse sources and select the current film’s market moves. A director sees approved links for the two characters in director notes, from the approval day onward. Moves require consecutive readings within both characters’ routine knowledge. The library itself is a present-day research tool. No stake text goes into the shared cue. No AI calls, automatic emotional changes or publication are triggered by linking.

## Release

Apply the additive market_stakes migration before enabling the library. Existing rehearsal can still load moves without the table. Test with a director of both films, a single-film director and a collaborator. Exercise a context-only link, a paused contract and a withdrawn stake.

## Preview emotional reactions

In the market library select a stake and move the what-if slider to test a hypothetical change in the likelihood of that future. This works without a contract. The slider resets when you switch stakes or refresh the library.

**Preview all linked reactions** separately checks the film's approved Yes and No links across tracked characters on the open day. It uses each character's routine cutoff and the previous calendar date. Missing or invalid readings cannot establish a move. The film needs a timeline anchor or an earliest bubble snapshot for dated previews. A market price is a signal of trader expectations. It establishes neither an event nor what caused the move.

For a Yes link use the daily Yes change in percentage points rounded to one decimal. Reverse its sign for a No link. Multiply by signed desirability divided by 100. A positive result suggests happiness and a negative one suggests stress. For example, a 20-point rise with a −75 Yes stake suggests +3 stress. For each contract and character, take the strongest magnitude on each axis, divide by five, round to the nearest integer and cap at ten. These are provisional writing choices. They allow mixed feelings. There is no total across contracts.

This preview never records an exposure or changes mood, history, rules or posts. Check for news and other contracts covering the same development before making a manual mood adjustment. No automatic decay, carryover or resolution is applied here.
