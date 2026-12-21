import assert from "node:assert/strict";
import test from "node:test";
import {
  launchPressure,
  type ConfirmedLaunch,
  type LaunchForecast,
  type PressureInput,
} from "../../lib/rehearsal/launch-pressure";
import { launchCalendar } from "../../lib/rehearsal/launch-calendar";
import { replayWatch } from "../../lib/rehearsal/concern-watch";
import { rivalTape } from "./rival-fixture";
import { date } from "./standing-fixture";

const launch: ConfirmedLaunch = {
  lab: "Fictional lab",
  product: "A1",
  region: "US",
  day: 8,
  date: date(7),
  event: "version-1",
  relevance: 0.8,
};
const q: LaunchForecast = {
  event: "version-2",
  source: "availability",
  date: date(21),
  deadline: date(28),
  probability: 0.5,
  drift: 0.2,
  relevance: 0.75,
};
const opening: PressureInput = { confirmed: [], forecasts: [], asOf: date(21), lastOwnRelease: null };
const forecast = (...forecasts: LaunchForecast[]) => launchPressure({ ...opening, forecasts });

test("Each observed launch decays from its release date and only counts after our most recent release", () => {
  const { world, tape, reader } = rivalTape();
  const attention = replayWatch(world, reader, tape).attention;
  const launches = rivalTape().launches;
  const read = (day: number) => {
    const eligible = launchCalendar(attention, launches, day);
    return launchPressure({
      ...opening,
      asOf: date(day - 1),
      lastOwnRelease: date(10),
      confirmed: eligible.confirmed.map((c) => ({
        ...c,
        event: c.product,
        relevance: c.region === "CN" ? 0.5 : 1,
      })),
    });
  };
  assert.deepEqual(read(15), { pressure: 0, expected: 0, confirmed: 0, contributions: [] });
  assert.equal(read(16).confirmed, 0.5);
  assert.equal(read(21).contributions.length, 2);
  assert.equal(read(21).expected, 0);
  const input = { ...opening, confirmed: [launch, launch, { ...launch, date: date(8) }] };
  assert.equal(launchPressure(input).confirmed, 0.4);
  assert.equal(launchPressure(input, { halfLife: 7 }).confirmed, 0.2);
  assert.equal(launchPressure({ ...input, lastOwnRelease: date(7) }).confirmed, 0);
  assert.equal(launchPressure({ ...input, lastOwnRelease: date(8) }).confirmed, 0);
});

test("Rising nearby prospects raise pressure, without certifying access or revealing a future release", () => {
  const rising = forecast(q);
  assert.equal(rising.expected, 0.15);
  assert.equal(rising.pressure, 0.05);
  assert.equal(rising.confirmed, 0);
  for (const edit of [
    { drift: 0 },
    { drift: -0.2 },
    { probability: 0.4 },
    { date: date(15) },
    { deadline: date(30) },
    { relevance: 0.25 },
  ]) {
    assert.ok(forecast({ ...q, ...edit }).pressure < rising.pressure);
  }
  assert.equal(forecast({ ...q, deadline: date(21) }).expected, 0.225);
  const future = { ...launch, event: q.event, date: date(22), day: 23 };
  assert.deepEqual(launchPressure({ ...opening, confirmed: [future], forecasts: [q] }), rising);
  const seen = launchPressure({ ...opening, asOf: date(22), confirmed: [future], forecasts: [q] });
  assert.equal(seen.confirmed, 0.8);
  assert.equal(seen.expected, 0);
  assert.deepEqual(seen.contributions, [
    { event: q.event, kind: "confirmed", date: date(22), value: 0.8, sources: [] },
  ]);
});

test("Multiple contracts and duplicates on one development cannot multiply its contribution", () => {
  const also = { ...q, source: "capability", drift: -0.2 };
  const older = { ...q, probability: 0.9, date: date(18) };
  const rows = [q, older, also, q, also];
  const before = structuredClone(rows);
  const result = forecast(...rows);
  assert.deepEqual(rows, before);
  assert.deepEqual(result, forecast(...rows.reverse()));
  assert.equal(result.expected, 0.125);
  assert.equal(result.contributions.length, 1);
  assert.deepEqual(result.contributions[0].sources, ["availability", "capability"]);
  assert.equal(forecast(q, { ...q, source: "alternate" }).expected, forecast(q).expected);
  assert.equal(forecast(q, { ...q, event: "other", source: "alternate" }).expected, 0.3);
  assert.throws(() => forecast(q, { ...q, event: "other" }), /contract link/);
  assert.throws(() => forecast(q, { ...q, probability: 0.7 }), /contract reading/);
  const found = { ...launch, event: q.event };
  for (const item of [found, { ...found, relevance: 0 }]) {
    assert.equal(launchPressure({ ...opening, confirmed: [item], forecasts: rows }).expected, 0);
    assert.equal(
      launchPressure({ ...opening, lastOwnRelease: date(15), confirmed: [item], forecasts: rows }).pressure,
      0,
    );
  }
});

test("Never carry a pre-reset change or future reading into an earlier snapshot", () => {
  for (const edit of [
    { source: "" },
    { event: " " },
    { date: date(22) },
    { date: "2026-02-29" },
    { deadline: date(20) },
    { deadline: "2026-07-25T11:00:00Z" },
    { relevance: -1 },
    { probability: 50 },
    { drift: NaN },
  ]) {
    assert.deepEqual(forecast({ ...q, ...edit }), forecast());
  }
  const reset = { ...opening, lastOwnRelease: date(20) };
  assert.equal(
    launchPressure({
      ...reset,
      forecasts: [
        { ...q, date: date(19) },
        { ...q, date: date(20) },
      ],
    }).expected,
    0,
  );
  assert.equal(launchPressure({ ...reset, forecasts: [q] }).expected, forecast({ ...q, drift: 0 }).expected);
  assert.deepEqual(forecast(q, { ...q, date: date(22), probability: 1 }), forecast(q));
  assert.equal(launchPressure({ ...opening, forecasts: [q], asOf: date(29) }).expected, 0);
});

test("The three tuning controls are bounded. Disabling forecasts leaves release evidence intact", () => {
  const input = { ...opening, confirmed: [launch], forecasts: [q] };
  assert.deepEqual(launchPressure(input, { forecastWeight: 0 }), launchPressure({ ...input, forecasts: [] }));
  assert.equal(launchPressure(input, { forecastWeight: 1 }).expected, 0.3);
  assert.equal(launchPressure(input, { saturation: 1 }).pressure, 0.55);
  assert.equal(
    launchPressure(
      {
        ...opening,
        forecasts: [{ ...q, probability: 0.99, drift: 0.4, deadline: date(21), relevance: 1 }],
        confirmed: [launch],
      },
      { forecastWeight: 1, saturation: 1 },
    ).pressure,
    1,
  );
  for (const invalid of [
    { halfLife: 0 },
    { halfLife: 366 },
    { forecastWeight: NaN },
    { forecastWeight: 1.1 },
    { saturation: 0 },
    { saturation: 101 },
  ])
    assert.throws(() => launchPressure(input, invalid), /settings/);
  for (const invalid of [{ asOf: "2026-06-31" }, { lastOwnRelease: date(22) }, { lastOwnRelease: "" }])
    assert.throws(() => launchPressure({ ...input, ...invalid }), /release window/);
});
