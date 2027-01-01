# Round 49: passed, 7 of 7 gates. With the pressure above him Johnny speaks, and the warning dies with Jacques or Armand

The old chain failed against eight real disasters (`cases/README.md`): it lost warnings at the source, and most real ones were lost by people who had been told. This round rebuilds it, on 600 stories never used (68000 to 68599), scored over 200 findings before any crash.

What changed:
- The pressure to deliver rises with rank. It weighs on Jacques and Armand, both when they decide to rely on something and when they decide what to pass on.
- Johnny gives some thought to what a mistake would do. How much differs from story to story.
- When Jacques doesn't want a warning, Johnny is made to feel it, and learns from it.

| Gate | Result | |
| --- | ---: | --- |
| The old settings lose more at the source than most real cases do | +1.68 [1.60, 1.75] | pass |
| The new ones lose fewer | −1.12 [−1.23, −1.03] | pass |
| Jacques always passes on what he knows: at least 0.5 fewer wrong findings in 100 get out unwarned | −1.29 [−1.48, −1.11] | pass |
| Jacques asks Johnny to take it out, and Johnny always refuses: at least 0.3 fewer | −0.99 [−1.17, −0.83] | pass |
| Johnny also tells Armand himself: at least 0.3 fewer | −0.96 [−1.15, −0.77] | pass |
| But he speaks up at least 3 times fewer in 100 | −5.0 [−6.4, −3.7] | pass |
| Having to ask Johnny loses fewer than burying it | −0.30 [−0.40, −0.20] | pass |

| | Wrong and unwarned | Johnny speaks up | He takes it out | Share lost with Johnny / Jacques / Armand |
| --- | ---: | ---: | ---: | --- |
| Old settings | 4.8 | 12% | | 98 / 2 / 1 |
| Jacques can bury it | 3.3 | 95% | | 15 / 47 / 38 |
| Jacques asks Johnny to take it out | 3.0 | 95% | 13% | 17 / 38 / 45 |
| Johnny always refuses | 2.0 | 99% | 0% | 3 / 0 / 97 |
| Jacques always passes it on | 2.0 | 99% | | 3 / 0 / 97 |
| Johnny also tells Armand | 2.3 | 90% | | 44 / 20 / 36 |
| Armand asks Jacques what was left out | 2.3 | 89% | | 44 / 20 / 36 |

**This corrects round 40.** There Jacques's honesty could not help, because he was told nothing. Once Johnny speaks, Jacques can prevent more than a third of the harm. So can a Johnny who refuses.

**Going around Jacques has a price.** Jacques then leaves warnings out more often, because Armand has them anyway. Johnny is made to feel it more often, and speaks a little less.

**Nobody in the lab can finish the job alone.** With Jacques and Johnny both honest, what is left dies with Armand.

## Where each conclusion flips

| Finding | Assumed number (ours) | Where it changes |
| --- | --- | --- |
| Fewer lost at the source | All four tested | Holds everywhere tested. Close at twice the price for being unwelcome (−0.17) |
| Jacques can help | Pressure (2), blame for a missing warning (2) | Smaller at half the pressure (−0.3). Nothing at twice the blame, where he already passes it on |
| Johnny can refuse | The same | The same |
| Going around helps | Pressure, price for being unwelcome (1) | Nothing at half the pressure. Unclear at twice the price |
| Going around costs | Pressure, how much he cares (2), the price | Under 3 at twice the pressure, twice the care or half the price |
| Asking him is safer | Pressure | No difference at twice the pressure, where Johnny gives in whenever he is asked |

The sensitivity lines for the old settings replace that arm's own zero pressure, so they don't test it. They show the chain changing from the old kind to the new kind as pressure is added.

**Checked on eight new cases.** The rebuilt chain expects 0 to 3 of them to be lost at the source, and 2 were (`cases/second.md`).

**Limits.**
- We changed the rules after seeing the first eight cases, and tried three versions on 150 practice stories. The first two never lost a warning at the source. The third added the price for being unwelcome. All numbers are ours.
- Around and probes come out almost the same, because in both Armand simply learns what Jacques knew.
- Nobody here has the inner life of rounds 44 to 48. Their crash still comes from the old chain.

**Next.** Put this chain under the inner lives, then bring in the secondary cast.
