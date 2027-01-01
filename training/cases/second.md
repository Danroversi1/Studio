# A second set of eight, for the rebuilt chain

Round 49 rebuilds the chain because the old one failed on the first eight cases. The rebuilt one was shaped with those cases in mind, so they can't test it. These eight can. The list, the rules and the model's answer are fixed before any of them is opened for this check, and no case may be dropped.

**Cases.** Piper Alpha (1988), King's Cross (1987), Nimrod XV230 (2006), Grenfell Tower (2017), Upper Big Branch (2010), Lac-Mégantic (2013), the Vajont dam (1963) and the Sewol ferry (2014).

**Rules.** The three questions and the coding in README.md, unchanged.

**The model's answer.** The share of lost warnings that stop at the source in round 49's "buried" arm.

**Pass mark.** The number of the eight lost at the source lies inside the middle 95% of what that share gives for eight cases. The old chain's 96% must fail on the same eight, or they can't tell the two apart.

**What to expect.** Claude knows the outline of these cases too. Eight cases leave a wide band, so a pass rules out the old chain and little else.

Round 49 has run: the share is 14.9%, so the model expects 0 to 3 of the eight. The old chain expects 6 to 8. A count of 4 or 5 fails both.

# Result: passed. The rebuilt chain fits, and the old one fails again

The list, the rules and both answers were committed before the cases were coded (`be98df9`, `10a068e`).

| | Expected for eight cases | Real cases |
| --- | ---: | ---: |
| Rebuilt chain | 0 to 3 lost at the source | 2 |
| Old chain | 6 to 8 | 2 |

| Case | Voiced | Lost at | Asked | What the source says |
| --- | --- | --- | --- | --- |
| [Piper Alpha, 1988](https://www.aiche.org/sites/default/files/docs/embedded-pdf/Piper_Alpha-case-history.pdf) | yes | top | yes | A report about a year earlier told management that a large gas fire could seriously threaten safe evacuation. Management discounted it. |
| [King's Cross, 1987](https://humanfactors101.com/incidents/kings-cross-fire-1987/) | yes | middle | no | The Fire Brigade and internal inquiries had warned. Recommendations did not reach the right people or were not acted on, and fires were called smoulderings. |
| [Nimrod XV230, 2006](https://assets.publishing.service.gov.uk/government/uploads/system/uploads/attachment_data/file/229037/1025.pdf) | no | source | no | BAE Systems deliberately did not disclose the scale of the hazards it had left open. The customer's adviser asked no intelligent questions. |
| [Grenfell Tower, 2017](https://insidehousing.co.uk/news/systematic-dishonesty-by-product-manufacturers-very-significant-reason-for-grenfells-deadly-cladding-inquiry-concludes-88334) | no | source | no | Arconic had a test in which its panel did badly, and withheld it from the body that certified it. |
| [Upper Big Branch, 2010](https://www.npr.org/2011/05/19/136426906/report-blasts-massey-for-deviance-in-safety-culture) | yes | middle | no | Miners told managers again and again that there was too little air. The managers did not fix it. |
| [Lac-Mégantic, 2013](https://bst-tsb.gc.ca/eng/rapports-reports/rail/2013/r13d0054/r13d0054-r-es.html) | yes | top | no | The engineer told the traffic controller about the smoke. They agreed to leave the train as it was until morning. |
| [Vajont dam, 1963](https://en.wikipedia.org/wiki/Vajont_Dam) | yes | top | yes | Three experts warned the company that the mountainside was unstable. It filled the reservoir. |
| [Sewol ferry, 2014](https://cbsnews.com/news/off-duty-south-korea-ferry-captain-says-he-warned-sewol-was-unstable-after-modifications) | yes | top | no | A captain says he warned the owners that the ship was unstable with too much cargo, and was ignored. |

**Looking at all sixteen, not registered.** Four were lost at the source, seven in the middle and five at the top. The rebuilt chain gives 15%, 47% and 38%, which is about 2, 8 and 6 of sixteen. The first eight shaped it, so this is a description and not a test.

**How firm it is.**
- The band is wide. The pass rules out the old chain. Many other chains would pass too.
- It tests where warnings are lost. It does not test what would have saved them.
- Claude coded alone, knowing both answers. A second reader should repeat it.
- The sources are of different strength. Vajont rests on Wikipedia, King's Cross and Piper Alpha on case summaries, Grenfell and Upper Big Branch on news reports of the inquiries. The Sewol warning is the captain's own account.
- Grenfell and Nimrod are coded as the source because the company that knew did not tell the one that had to decide. Inside Arconic a manager did pass warnings to senior staff, so read one company at a time it would be the top. The count would then be 1, and the result the same.
- At Lac-Mégantic the controller is counted as the one who decided. Counting that as the middle changes nothing here.
