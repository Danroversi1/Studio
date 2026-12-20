import type { Cue, Pressure } from "./types";
import { compatibleReport, reportMatcher } from "./relevance";

type Story = { title: string; date: string; key: string; item: string; reached: number };
type Lead = {
  reason: string;
  angle?: Cue["angle"];
  question?: string;
  investigate?: boolean;
  earlier?: Story;
};
const clean = (s: string) =>
  s.normalize("NFKC").toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim();

const disclaimed =
  /\b(?:debunk\w*|false|myth|misleading|retract\w*|fiction\w*|whether|plans? to|test if|lack of evidence|no evidence|denies|denied|satire|rumou?r)\b|\?/;

// Recognize the subject doing the changing. People being watched by AI and
// changes to a monitoring tool aren't findings about how a model behaves.
function observation(text: string) {
  const subject =
    /\b(?:ai(?: (?:models?|assistants?|systems?|agents?|chatbots?))?|language models?|llms?|chatbots?|artificial intelligence)\b/;
  if (disclaimed.test(text) || /\b(?:not|no|never|unchanged|same|without)\b|n't\b/.test(text)) return false;
  const found = subject.exec(text);
  const clause = found && text.slice(found.index + found[0].length).trim();
  if (!clause) return false;
  const response =
    /^(?:(?:can|may|might|sometimes|reportedly|appear to|seem to|will) )?(?:(?:chang\w*|alter\w*|switch\w*|adapt\w*|revis\w*) (?:their |its )?(?:answers?|behaviou?r|responses?|replies|outputs?)|(?:behav\w*|respond\w*|answer\w*|act\w*) differently|giv\w* different answers?)\b/;
  const action = clause.match(response)?.[0];
  if (!action) return false;
  const condition = clause
    .slice(action.length)
    .trim()
    .replace(/^only /, "");
  const passive =
    /^(?:they(?:'re| are) |it(?:'s| is) )?(?:being )?(?:monitored|observed|watched|tested|evaluated|assessed)\b/;
  if (/^(under observation|under scrutiny|during (?:an? )?evaluations?)\b/.test(condition)) return true;
  if (!/^(when|if|once|while|whenever) /.test(condition)) return false;
  const after = condition.replace(/^\w+ /, "");
  const observed = after.replace(/^(?:they|it) (?:know|think|realize|detect|sense)s? (?:that )?/, "");
  return (
    passive.test(observed) ||
    /^(?:somebody|someone|a human|researchers) (?:is |are )?watching\b/.test(observed) ||
    (observed !== after && /^a test\b/.test(observed))
  );
}

// A pair is a reason to compare coverage, never proof it is the same discovery.
// Require the same subject and a specific shared description of the problem.
function breakthrough(title: string) {
  const text = clean(title);
  if (
    disclaimed.test(text) ||
    !/\b(?:ai|artificial intelligence) (?:(?:may|might|could|has|have|possibly|allegedly|reportedly|now|finally) ){0,4}(?:solved|conquered|cracked)\b/.test(
      text,
    ) ||
    !/\b(?:greatest|biggest|hardest|most important)\b/.test(text) ||
    !/\b(?:challenge|problem|puzzle)\b/.test(text) ||
    /\b(?:not|never|false|myth|debunk\w*)\b|n't\b|\?/.test(text)
  )
    return;
  const subject = text.match(/\b(mathematics|maths?|physics|chemistry|computing)\b/)?.[1];
  if (!subject) return;
  return {
    subject: subject.replace(/^maths?$/, "mathematics"),
    hedged: /\b(?:may|might|possibly|could|perhaps|allegedly|reportedly|claims?)\b/.test(text),
  };
}

// Compile once for each approved concern. No character IDs, job titles,
// other people's knowledge or unlocked profile fields participate.
export function reportReader(
  c: Pick<Pressure, "title" | "test">,
  stake: string | undefined,
  rules: string[],
) {
  const match = reportMatcher(c, stake, rules);
  const aim = clean(c.title),
    test = clean(c.test),
    theme = aim + " " + test;
  const safety = rules.map(clean).filter((r) => /\bsafety\b/.test(r));
  const comparison =
    /\b(?:ai|models?|llms?|artificial intelligence)\b/.test(aim) &&
    /\b(?:monitored|unmonitored|monitoring|under observation|watched|being tested)\b/.test(theme);
  const linkedOnly = comparison && stake ? reportMatcher({ title: "", test: "" }, stake, rules) : undefined;
  const standard =
    /\bsafety (?:threshold|standard|criteria|bar)\b/.test(aim) &&
    /\b(?:ai|model|artificial intelligence)\b/.test(theme);
  const release =
    /\b(?:release|launch|deployment|rollout)\b/.test(aim) &&
    /\b(?:harm|danger|damage|hurt)\b/.test(theme) &&
    (/\b(?:ai|model|artificial intelligence)\b/.test(aim) ||
      safety.some(
        (r) =>
          /\b(?:release|deployment|rollout)\b/.test(r) && /\b(?:testing|control|evaluation|model)\b/.test(r),
      ));
  const reporting =
    /\b(?:attribution|wrong name|misidentif\w*|name a source)\b/.test(theme) &&
    /\b(?:viewers|broadcast|newsroom|reporting|story)\b/.test(theme) &&
    safety.some((r) => /\b(?:verify|verifiable|corroborate|verification)\b/.test(r));
  const intervention =
    /\b(?:agi|ai|artificial intelligence|model|agent)\b/.test(aim) &&
    /\b(?:intervene|stop the system|shut (?:it|the system) down)\b/.test(theme);
  const retelling =
    /\b(?:certainty|uncertainty|caveat\w*|qualifier\w*)\b/.test(theme) &&
    /\b(?:account|readers|audience|retell\w*|published|reporting)\b/.test(theme);

  return (story: Story, earlier: Story[]): Lead | undefined => {
    const text = clean(story.title);
    const observed = observation(text);
    // A lookalike headline must not get back in by matching three generic words.
    if (comparison && !observed) {
      const reason = linkedOnly?.(story.title);
      return reason ? { reason } : undefined;
    }
    if (observed && (comparison || standard || release || reporting)) {
      if (!compatibleReport(c, story.title)) return;
      const reason = "Possible match · a model’s behavior may depend on being watched";
      if (comparison)
        return {
          reason,
          angle: "evaluation",
          question:
            "Would an outside team get the same answers if the model couldn’t tell it was being tested?",
        };
      if (standard)
        return {
          reason,
          angle: "standard",
          question:
            "Would we clear the original safety threshold if we set aside tests the model could recognize?",
        };
      if (release)
        return {
          angle: "release",
          reason: reason + " · release safety rule",
          question:
            "Could the checks I relied on before release have missed what people actually experienced?",
        };
      return {
        reason: reason + " · verification rule",
        investigate: true,
        question: "Can a second source confirm what changed before I name anyone on air?",
      };
    }
    const missingBoundary =
      /\b(?:agents?|ai systems?) (?:aren't|isn't|are not|is not) (?:actually |fully |properly )?(?:sandboxed|isolated)\b/.test(
        text,
      );
    const escape =
      /\b(?:agents?|ai systems?) (?:can )?escap(?:e|ed|es) (?:their |its |the |a )?sandbox\b/.test(text);
    if (
      intervention &&
      (missingBoundary || escape) &&
      !disclaimed.test(text) &&
      !/\b(?:travel|estate|insurance|sports|secret|federal|no|never|untrue)\b/.test(text) &&
      compatibleReport(c, story.title)
    )
      return {
        reason: "Possible match · a report questions agent containment",
        question: "If an agent gets outside its test environment, could we still stop it?",
      };
    if (retelling) {
      const later = breakthrough(text);
      if (later) {
        if (later.hedged || !compatibleReport(c, story.title)) return;
        const prior = earlier.find((s) => {
          // Publication and discovery can run in opposite orders.
          if (
            s.reached >= story.reached ||
            (s.item && s.item === story.item) ||
            s.key === story.key ||
            !compatibleReport(c, s.title)
          )
            return false;
          const first = breakthrough(s.title);
          return first?.hedged && first.subject === later.subject;
        });
        if (!prior) return;
        return {
          reason: "Possible match · two reports differ in certainty",
          earlier: prior,
          question:
            "Do both accounts describe the same result? What evidence justifies the stronger wording?",
        };
      }
    }
    const reason = match(story.title);
    return reason ? { reason } : undefined;
  };
}
