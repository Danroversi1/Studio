// Synthetic, versioned inputs for the offline benchmark. Neither trial history
// nor approved character material belongs in this file.
import { relationshipPolicy } from "./frames";
import type { Actor, Pressure, Seed } from "./types";

export const calendars = Object.freeze(Array.from({ length: 10 }, (_, i) =>
  new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10)));

function aim(id: string, title: string, test: string, intensity: number, kind: Pressure["kind"] = "Aspiration"): Pressure {
  return { id, title, test, kind, intensity, fade: 0 };
}
function person(id: string, stress: number, ...concerns: Pressure[]): Actor {
  return { id, name: id, role: "supporting", stress, restStress: 12, happiness: 0,
    restHappiness: 0, rate: 25, threshold: 60, scored: false, views: [], concerns };
}

export function learningFixture(anchor: string): Seed {
  if (!calendars.includes(anchor)) throw Error("Unregistered learning calendar");
  const date = (day: number) => new Date(Date.parse(anchor) + (day - 1) * 86400000).toISOString().slice(0,10);
  const lou = person("Lou", 44,
    aim("safety", "Check public monitoring results", "An independent review reproduces the result.", 70, "Fear"));
  const zed = person("Zed", 24,
    aim("method", "Ask Lou about an unfinished result", "Find a test that could disprove it.", 70));
  const ari = person("Ari", 38,
    aim("time", "Protect time together with Lou", "Agree on a date.", 70),
    aim("edition", "Seek advice before going to print", "The editor has a second opinion.", 62));
  // A strained reporter starts above threshold and can recover. Their actual
  // witnessed history determines the prior, including any decision to wait.
  const noor = person("Noor", 66,
    aim("accuracy", "Verify a public claim", "An independent check settles the issue.", 70, "Fear"),
    aim("sources", "Consult another researcher", "Get advice on the public methods section.", 65));
  noor.views.push({ partner: lou.id, trust: 60 });
  const actors = [lou, zed, ari, noor];
  const common = { project_id: "fiction", revision: 1, hub_id: lou.id, hub_revision: 1, other_revision: 1 };
  const relationships = relationshipPolicy("fiction", actors, [
    { ...common, kind: "research", other_id: zed.id, concern_id: "method", policy: {
      hub: { rule: 1, behavior: "recheck", knowledge: "conceals", outlook: "open" },
      other: { rule: 1, behavior: "share", knowledge: "knows", outlook: "open" },
    } },
    { ...common, kind: "home", other_id: ari.id, concern_id: "time", policy: {
      hub: { rule: 2, behavior: "defer", knowledge: "unknown", outlook: "open" },
      other: { rule: 2, behavior: "ask", knowledge: "unknown", outlook: "guarded" },
    } },
  ]);
  const exposures: Seed["exposures"] = [];
  // Two independent public reports per cycle. The editor can be pulled back
  // to work by an actual letter. Nobody at home receives the peer's private act.
  function report(day: number, reader: Actor, topic: string, verifier: Actor, check: string) {
    const id = "public-" + day;
    for (const [actor, concern, lag] of [[reader, topic, 0], [verifier, check, 1]] as const) {
      exposures.push({ actor: actor.id, day: day + lag, through: date(day + lag), coverage: true, surveys: [],
        cues: [{ id, subject: id, title: "Monitoring comparison " + day, date: date(day), angle: "evaluation",
          concern, type: "Report", reason: "An open evaluation was published.",
          effect: lag ? "uncertain" : "raise", stress: 2, happiness: 0 }] });
    }
  }
  for (const start of [1, 10, 19]) {
    report(start + 1, ari, "edition", noor, "accuracy");
    report(start + 5, noor, "sources", lou, "safety");
  }
  return {
    day: 1, anchor, today: date(30), actors, exposures, regions: [], relationships,
    intentPolicy: { version: 1, moves: [] }, emotionalFeedback: true, relationshipLearning: true,
    interpretSilence: true,
    directorBeats: [10, 19, 28].map(day => ({
      id: "booking-" + day, origin: "director", basis: "fiction", day, intensity: 1,
      text: "The booking office needs a date.", actors: [ari.id],
      links: [{ actor: ari.id, concern: "time", reading: "opportunity" }],
    })),
  };
}
