# Trust rules in daily rehearsal

**Off by default, and nothing in Studio can turn this on yet.** A rehearsal uses these rules only if its seed has `trustRules: true` and route learning version 2 (PR 67) is on. No page, setting or migration sets that flag. A switch for directors needs a migration, so it is a separate change.

## What changes for a character

When two people have agreed on an evening and it is staged, each remembers whether the other kept it.

- A cancelled evening hurts the one who was let down: 0.30 times how sure they were. While they have faith they are 95% sure.
- An evening kept leaves 70% of the hurt they carry.
- From 0.50 on they stop taking the other's word. Two cancellations in a row do it, one does not.
- After that they are only as sure as the record suggests, until kept evenings bring them back under 0.50.

Someone who has stopped taking the other's word reads a delay as they would under strain. In the test, Lee cancels twice and then puts Sam off. With the rules on, Sam's next question is for "a date they could count on this time". With them off, Sam asks when they could make time.

The morning brief and Watch say when someone is let down, stops taking the other's word, or takes it again.

## Where it comes from

The formula and its numbers are from the offline training rounds in PR 82, mainly round 34. They are assumptions, not measurements. In round 34, faith with a limit was never clearly worse for Marie than always believing or always counting. The director chose how deeply a let-down hurts her: one broken word undoes about one good evening, which is the 0.30 used here.

The limit does not grow with a good history. Round 41 tried that. In a strong couple faith already broke after only about 5 let-downs in 100, so it changed little, and with an unreliable partner it left Marie slightly worse off. It mattered more for a Marie who is easily hurt, so revisit it if the director chooses one.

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
