# Does our chain lose warnings where real organisations lost them?

Rounds 40 to 48 say that when a warning is lost, it is lost at the source: under pressure Johnny leaves it out, and Jacques and Armand never hear it. Every rule behind that is ours. This is the first check against something we did not write.

## The rules, fixed before the cases were coded

**Cases.** Eight disasters with an official inquiry that says someone involved knew of the danger beforehand: Challenger (1986), Columbia (2003), the 737 MAX (2018 and 2019), the GM ignition switch (recalled 2014), the Herald of Free Enterprise (1987), Deepwater Horizon (2010), Texas City (2005) and Aberfan (1966). The list was fixed before the reports were opened for this check, and no case may be dropped afterwards.

**Three questions for each**, answered from the inquiry or from reporting that quotes it, with a link:

1. *Voiced.* Did those who first knew tell someone above them or in charge, before the disaster? Yes, partly or no.
2. *Lost at.* Where did the warning stop? **Source**: those who knew kept it to themselves. **Middle**: someone was told and did not pass it on, or passed on less. **Top**: those who decided had it, and went ahead.
3. *Asked.* Did those who decided ask about this danger and get a true answer before going ahead?

If a case fits two places, it is coded where the warning first stopped. "Partly" counts as voiced.

**The model's answer.** Among findings that go out wrong and unwarned although Johnny knew they were shaky, how often did it stop with him? It comes from the chain of rounds 44 to 48, before the crash, on 600 fresh stories (67000 to 67599).

**Pass mark.** The number of the eight that were lost at the source lies inside the middle 95% of what the model would give for eight cases. If it does not, the model puts the silence in the wrong place.

**What this cannot settle.** Eight cases are few, and they were picked because they are known. A warning nobody ever voiced leaves less for an inquiry to find, so silence at the source is probably undercounted. Claude knew the outline of these cases before fixing the rules, and expected the model to fail.

# Result: failed. The model puts the silence in the wrong place

Everything above was committed before the cases were coded (`3e12ef5`).

| | Lost at the source | Expected for eight cases |
| --- | ---: | ---: |
| Our chain | 96% (4,887 of 5,071) | 6 to 8 |
| Real cases | 2 of 8 | |

| Case | Voiced | Lost at | Asked | What the source says |
| --- | --- | --- | --- | --- |
| [Challenger, 1986](https://www.nasa.gov/history/rogersrep/v1ch5.htm) | yes | middle | no | Thiokol's engineers opposed the launch. Marshall's managers decided not to take it to Level II, and the four senior officials testified they did not know. |
| [Columbia, 2003](https://www.spaceflightnow.com/columbia/report/inflight.html) | yes | middle | no | Engineers asked for images three times and the requests were ended. Their open questions reached the mission management team as a short verbal summary, and nobody there asked for the analysis behind it. |
| [737 MAX, 2018 and 2019](https://www.cbsnews.com/news/boeing-737-max-faa-house-report-condemns) | yes | middle | no | A test pilot took more than 10 seconds to respond, and staff questioned the design. The questions were not thoroughly investigated or were dismissed, and the FAA was not told of the test. |
| [GM ignition switch, recalled 2014](https://www.nbcnews.com/storyline/gm-recall/gm-report-engineer-approved-switch-hell-even-though-it-didn-n123791) | no | source | no | The engineer approved a switch below specification. The report found nobody else at GM who had received or reviewed the test results. |
| [Herald of Free Enterprise, 1987](https://assets.publishing.service.gov.uk/media/54c1704ce5274a15b6000025/FormalInvestigation_HeraldofFreeEnterprise-MSA1894.pdf) | yes | middle | no | Three captains asked for lights to show whether the doors were shut. Managers ashore turned them down. |
| [Deepwater Horizon, 2010](https://www.npr.org/sections/thetwo-way/2010/10/28/130895866/tests-showed-halliburton-cement-was-unstable-before-bp-oil-spill-panel-says) | partly | source | no | Early tests showed the cement was unstable. BP was sent the data of one of them inside a longer report, with no sign that anyone pointed it out, and no sign that BP asked. |
| [Texas City, 2005](https://www.csb.gov/u-s-chemical-safety-board-concludes-organizational-and-safety-deficiencies-at-all-levels-of-the-bp-corporation-caused-march-2005-texas-city-disaster-that-killed-15-injured-180/) | yes | top | yes | Studies and audits warned of a major accident and were shared with executives in London. Spending was cut again, and the response was too little and too late. |
| [Aberfan, 1966](https://api.parliament.uk/historic-hansard/commons/1967/oct/26/aberfan-disaster) | yes | middle | no | The borough's engineers wrote about the danger to the school in 1963. The Tribunal found that complaints were brushed aside by Coal Board officials. |

**What it means.** In seven of the eight, those who knew said something, fully or in part. In five the warning stopped in the middle, with people who had been told and did not carry it up. Our Jacques almost never gets that chance, because our Johnny almost never speaks.

**What we should stop saying.** Round 40's "the caveat is lost at the first step, and nobody further down can put it back" describes our rules. It is not how these disasters went. The results built on it (that Jacques's honesty can't help, in rounds 40 and 43) carry the same doubt. Rounds about what guilt, trust and responsibility do to people are not tested by this check, for or against.

**What agrees.** In seven of eight, those who decided did not ask and get a true answer. That fits round 47, where one person who asks is enough, but the cases only show that asking was missing. They do not show that it would have worked.

**How firm the coding is.**
- Claude coded all eight alone, knowing the model's answer. A second reader should repeat it.
- Deepwater Horizon is the doubtful one. BP was sent data that nobody flagged, which could be coded as the middle. Then the source count is 1 and the model fails by more.
- The pages for the 737 MAX, GM and Deepwater Horizon are news reports of the inquiry, Aberfan is a debate in Parliament about it, and Texas City is the investigators' own summary. The full reports were not read for these.
- "Asked" for Texas City is yes because the company commissioned the studies that warned it.

**Next.** A chain in which the one who knows often speaks, and the pressure sits on those in the middle. It must then be tested on cases not used here.
