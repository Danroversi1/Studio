import assert from "node:assert/strict";
import test from "node:test";
import { reportMatcher } from "../../lib/rehearsal/relevance";

const matcher = (title: string, rules: string[] = [], test = "", stake?: string) =>
  reportMatcher({ title, test }, stake, rules);

test("Press wording can identify a lead without repeating the author's phrasing", () => {
  const match = matcher("Journalist misidentifies a witness");
  assert.match(
    match("Reporter wrongly named a witness") ?? "",
    /related wording.*reporter, wrongly named, witness/,
  );
  assert.equal(match("Reporter wrongly named an employee"), undefined);
  assert.equal(match("Reporter named a witness in court"), undefined);
  assert.equal(
    match("Journalist misidentifies a witness"),
    "Possible match · concern · journalist, misidentifies, witness",
  );
});

test("A replication needs the target technology even when all the process words match", () => {
  const match = matcher("Lithography breakthrough", [], "Independent reproduction of results");
  assert.match(
    match("Independent team replicates lithography experiments") ?? "",
    /concern \+ resolution test.*lithography, independent, replicates/,
  );
  assert.equal(match("Independent team replicates battery breakthrough results"), undefined);
});

test("One personal rule can ground a terse concern, never a blend of rules or a private quote", () => {
  const title = "Will lithography work?";
  const headline = "Lithography microchip production stalls";
  assert.equal(matcher(title)(headline), undefined);
  assert.equal(
    matcher(title, ["Lithography microchip subsidies", "Lithography production budget"])(headline),
    undefined,
  );
  assert.equal(matcher(title, ["Battery microchip production stalls"])(headline), undefined);
  assert.equal(
    matcher(title, ["Confidential lithography semiconductor production failure"])(headline),
    "Possible match · related wording · concern + reaction rule · lithography, microchip, production",
  );
});

test("AI alone, a generic method, and repeated synonyms cannot bridge to a rule", () => {
  assert.equal(matcher("Will AI remain safe?", ["AI factory job cuts"])("AI factory layoffs"), undefined);
  assert.equal(
    matcher("Will battery testing succeed?", ["Chip testing fails"])("Chip testing fails"),
    undefined,
  );
  assert.equal(matcher("Keep the inquiry open", ["Open source licences"])("Open source licences"), undefined);
  assert.equal(matcher("Safety release launch")("Safety deployment rollout"), undefined);
  assert.equal(matcher("AI safety release")("AI security deployment"), undefined);
});

test("An expanded lead respects explicit AI subjects, announcement status, claims and deadlines", () => {
  const match = matcher("AGI safety release before 2030");
  assert.match(match("AGI safety rollout by 2030") ?? "", /related wording.*rollout/);
  for (const headline of [
    "AI safety rollout by 2030",
    "AGI safety rollout announced by 2030",
    "Company claims AGI safety rollout by 2030",
    "AGI safety rollout after 2030",
    "AGI safety rollout by 2031",
  ])
    assert.equal(match(headline), undefined, headline);
});

test("Contradictory timing or AI scope inside a personal rule cannot supply missing evidence", () => {
  const headline = "Lithography semiconductor production by 2030";
  for (const rule of [
    "Lithography microchip production after 2030",
    "Lithography microchip production by 2031",
    "AGI lithography microchip production",
  ])
    assert.equal(matcher("Lithography", [rule])(headline), undefined, rule);
});

test("The linked stake can stand alone but cannot lend the concern a missing word", () => {
  const report = "Factory layoffs at semiconductor plant";
  assert.match(
    matcher("School fees", [], "", "Factory microchip job cuts")(report) ?? "",
    /linked stake.*factory, semiconductor, layoffs/,
  );
  assert.equal(matcher("Factory job cuts", [], "", "Microchip prices")(report), undefined);
  assert.equal(matcher("Factory semiconductor job cuts")("Potato chip factory layoffs"), undefined);
});
