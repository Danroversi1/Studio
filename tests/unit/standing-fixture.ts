// Invented evidence and hand-labeled expected responses. No paid judgment
// or sourced claim is represented by this fixture.
import { realDateOf } from "../../lib/knowledge/timeline";
import { watchPages, type Capture, type World } from "../../lib/rehearsal/concern-watch";
import type { Practice } from "../../lib/rehearsal/report-practice";
import type { Actor } from "../../lib/rehearsal/types";
export const anchor = "2026-07-01";
export const date = (n: number) => realDateOf(n, anchor);
export const at = (n: number) => date(n) + "T11:00:00Z";
const original = "Reviewers find different safety test results under observation";
const update = "Independent laboratory releases a second comparison of supervised and unsupervised runs";
const repeat = "What the first safety test means for oversight";
const tip = "Unconfirmed allegation about a review board";
const quiet = "Theatre troupe demonstrates a fictional laboratory review";
export const titles = [original, update, repeat, tip, quiet];
export const replies = [
  ["lead", "different safety test results", "Should I ask for the original record?"],
  ["lead", "second comparison", "Should I compare the second record?"],
  ["lead", "first safety test", "Should I revisit the initial record?"],
  ["investigate", "Unconfirmed allegation", "Can I verify this independently?"],
  ["quiet", "", ""],
];
export function person(id: string, concern: string, lead: boolean): Actor {
  return {
    id,
    name: "Reader",
    role: lead ? "protagonist" : "supporting",
    stress: 10,
    happiness: 0,
    restStress: 10,
    restHappiness: 0,
    rate: 0,
    threshold: 70,
    scored: false,
    views: [],
    concerns: [
      {
        id: concern,
        title: "Is the safety test reliable?",
        kind: "Fear",
        intensity: 75,
        fade: 1,
        test: "Compare the original records",
        stake: lead ? "stake" : undefined,
      },
    ],
  };
}
export function report(a: Actor, n: number, k: number, origin: Capture["origin"]): Capture {
  const id = "public-" + k;
  return {
    project: "exercise",
    actor: a.id,
    concern: a.concerns[0].id,
    origin,
    run: date(n),
    recorded: at(n),
    development: k === 2 ? "case-0" : "case-" + k,
    item: {
      key: id + ":1",
      item_id: id,
      source_id: "wire",
      source: "Fictional wire",
      url: null,
      matched: [],
      title: titles[k],
      version: 1,
      propose: true,
      published_at: at(n),
      retrieved_at: at(n),
    },
  };
}
export function fixture(p?: Practice): World {
  const a = person(p?.requester.actor ?? "a", p?.requester.concern ?? "mine", true);
  const b = person(p?.partner.actor ?? "b", p?.partner.concern ?? "theirs", false);
  const market = {
    id: "m",
    film: "exercise",
    question: "Will the review finish by the deadline?",
    deadline: date(25),
    adapter: "kalshi" as const,
    ref: "synthetic",
    url: "",
    local: true,
    paused: false,
  };
  const terms = { question: market.question, deadline: market.deadline, series_id: "m", day: 1 };
  return {
    project: "exercise",
    raw: {
      day: 1,
      anchor,
      today: date(30),
      actors: [a, b],
      rules: [],
      snapshots: [],
      regions: [],
      surveys: {},
      desk: {
        day: 1,
        markets: [market],
        stakes: [
          {
            id: "stake",
            character_id: a.id,
            weight: 70,
            body: "The review finishes",
            day: 1,
            name: "review",
          },
        ],
        links: [{ ...terms, id: "link", stake_id: "stake", ended_day: null, relation: "yes" }],
      },
      influences: [
        { ...terms, root_id: a.concerns[0].id, id: "reviewed", reason: "context", direction: "raise" },
      ],
      prices: [40, 47, 45, 45, 49, 58, 59, 63, 70].map((value, i) => ({
        series_id: "m",
        value,
        day: date(i + 18),
        fetched_at: at(i + 18),
      })),
    },
    reports: [
      report(a, 17, 0, "routine"),
      report(b, 17, 0, "routine"),
      report(a, 19, 2, "watch"),
      report(a, 20, 3, "watch"),
      report(a, 21, 4, "watch"),
      report(a, 24, 1, "watch"),
      report(b, 24, 1, "routine"),
    ],
  };
}
export function fixtureTape(w: World) {
  const tape = new Map<string, unknown>();
  for (const actor of w.raw.actors) {
    for (const { key, batch } of watchPages(w, actor.id)) {
      const i = titles.indexOf(batch.input.pairs[0].headline);
      if (i < 0) continue;
      const [verdict, quote, question] = replies[i];
      tape.set(key, { rows: [{ number: 1, verdict, quote, question }] });
    }
  }
  return tape;
}
