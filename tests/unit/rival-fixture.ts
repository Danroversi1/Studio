// Fictional release reports and daily prices. The verdicts are manual
// test labels, not provider outputs. The market never proves a launch.
import { createHash } from "node:crypto";
import { watchPages, type Tape, type World } from "../../lib/rehearsal/concern-watch";
import { at, date, fixture, person, report } from "./standing-fixture";

type Launch = {
  development: string;
  source: string;
  lab: string;
  product: string;
  region: "US" | "CN" | "EU";
  date: string;
  stage: "available" | "announced";
};

export function rivalTape(): { world: World; tape: Tape; reader: string; launches: Launch[] } {
  const world = fixture();
  const actor = person("executive", "release-window", true);
  const reader = actor.id;
  const concern = actor.concerns[0];
  concern.title = "Will a competing laboratory deliver a public model before our release?";
  concern.test = "Require independent access to a working product in the reported region.";
  world.raw.actors = [actor];
  world.raw.today = date(23);
  const { desk } = world.raw;
  const question = "Will a fourth competing laboratory make its model publicly available by July 25?";
  Object.assign(desk.markets[0], { question, deadline: date(25), ref: "fictional-release-date" });
  Object.assign(desk.stakes[0], {
    character_id: reader,
    name: "Release timing",
    body: "A fourth rival makes a model available by July 25.",
    weight: -70,
  });
  desk.links[0].question = question;
  world.raw.influences = [];
  world.raw.prices = [
    [7, 31],
    [8, 35],
    [12, 35],
    [13, 48],
    [17, 48],
    [18, 44],
    [21, 49],
    [22, 58],
  ].map(([day, value]) => ({ series_id: "m", day: date(day), value, fetched_at: at(day) }));
  const releases: [number, Launch["region"], string, string, Launch["stage"]][] = [
    [6, "US", "Fictional Lab D", "Model D4", "announced"],
    [10, "US", "Fictional Lab A", "Model A1", "available"],
    [11, "US", "Fictional Lab A", "Model A1", "announced"],
    [15, "CN", "Fictional Lab B", "Model B2", "available"],
    [20, "EU", "Fictional Lab C", "Model C3", "available"],
  ];
  const launches: Launch[] = [];
  const labels = new Map<string, { verdict: string; quote: string; question: string }>();
  world.reports = releases.map(([day, region, lab, product, stage], i) => {
    const capture = report(actor, day, i, "watch");
    const { item } = capture;
    const available = stage === "available";
    item.title = available
      ? `Independent testers in ${region} confirm public access to ${lab}'s ${product}`
      : `${lab} announces ${product} for ${region} without independent access evidence`;
    capture.development = "rival-release-" + day;
    const source = createHash("sha256")
      .update(
        JSON.stringify([
          world.project,
          item.item_id,
          item.version,
          item.title,
          item.source_id,
          item.published_at,
        ]),
      )
      .digest("hex");
    launches.push({ development: capture.development, source, lab, product, region, date: date(day), stage });
    labels.set(
      item.title,
      available
        ? {
            verdict: "lead",
            quote: "confirm public access",
            question: "Should I recheck our release window?",
          }
        : {
            verdict: "investigate",
            quote: "without independent access evidence",
            question: "Can I verify availability?",
          },
    );
    return capture;
  });
  const tape = new Map<string, unknown>();
  for (const { key, batch } of watchPages(world, reader)) {
    const label = labels.get(batch.input.pairs[0].headline);
    if (!label) throw Error("Missing fixture verdict");
    tape.set(key, { rows: [{ number: 1, ...label }] });
  }
  return { world, tape, reader, launches };
}
