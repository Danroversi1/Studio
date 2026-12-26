# Trust rules in daily rehearsal

**Off by default, and nothing in Studio can turn this on yet.** A rehearsal uses these rules only if its seed has `trustRules: true` and route learning version 2 (PR 67) is on. No page, setting or migration sets that flag. A switch for directors needs a migration, so it is a separate change.

## What changes for a character

When two people have agreed on an evening and it is staged, each remembers whether the other kept it.

- A cancelled evening hurts the one who was let down: 0.30 times how sure they were. While they have faith they are 95% sure.
- An evening kept leaves 70% of the hurt they carry.
- From 0.50 on they stop taking the other's word. With no history, two cancellations in a row do it and one does not. After five kept evenings it takes three.
- After that they are only as sure as the record suggests, until kept evenings bring them back under 0.50.

Someone who has stopped taking the other's word reads a delay as they would under strain. In the test, Lee cancels twice and then puts Sam off. With the rules on, Sam's next question is for "a date they could count on this time". With them off, Sam asks when they could make time.

The morning brief and Watch say when someone is let down, stops taking the other's word, or takes it again.

## Where it comes from

The formula and its numbers are from the offline training rounds in PR 82, mainly round 34. They are assumptions, not measurements. In round 34, faith with a limit was never clearly worse for Marie than always believing or always counting. The director chose how deeply a let-down hurts her: one broken word undoes about one good evening, which is the 0.30 used here.

The limit grows by 0.05 for each kept evening the person remembers, fading as newer ones are settled. In round 42 a reliable Johnny went through a bad spell. With this rule Marie kept faith in him for 83% of it rather than 58%, at no cost to her. Round 41 shows the price: with a Johnny who is never reliable, it keeps her believing him longer and leaves her slightly worse off.

## Limits

- Only agreed evenings count, and those need route learning and validated readings that lead to a booking. An evening whose outcome is unknown changes nothing.
- At home the change shows only in the person who asks for time. The other person's hurt is recorded, but their replies do not depend on it yet.
- A research pair has no agreed evenings, so nothing changes between Johnny and Ilya.
- **Lost caveats (round 40) are not included.** Letters in the rehearsal always carry the full result, so there is no caveat to lose. Adding that needs a new kind of message, and round 40 passed only 3 of its 6 gates.
- **Big evenings (round 37) are not included.** The rehearsal does not know which evenings matter more.

## Review

```sh
node --import tsx --test tests/unit/trust-rules.test.ts
```
