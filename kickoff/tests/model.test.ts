import assert from "node:assert/strict";
import test from "node:test";
import { archive, backtest, demoFixtures, enrich } from "../src/lib/football";
import { analyse, estimate, poisson, resultProbabilities } from "../src/lib/model";

const near = (value: number, expected: number) => assert.ok(Math.abs(value - expected) < 1e-9, `${value} != ${expected}`);
const date = "2026-12-15";
const demo = demoFixtures(date).find(match => match.homeId === "en1" && match.date === date)!;

test("Poisson probabilities conserve mass and yield symmetric match outcomes", () => {
  const values = poisson(2.2);
  near(values.reduce((sum, p) => sum + p, 0), 1);
  near(values[0], Math.exp(-2.2));
  near(values[1], 2.2 * values[0]);
  const probabilities = resultProbabilities([1.4, 1.4]);
  near(probabilities[0], probabilities[2]);
  near(probabilities.reduce((sum, n) => sum + n, 0), 1);
});

test("every demo fixture has deterministic descending goal probabilities", () => {
  const fixtures = demoFixtures(date);
  assert.equal(new Set(fixtures.map(fixture => fixture.id)).size, fixtures.length);
  for (const fixture of fixtures) {
    const match = enrich(fixture);
    const analysis = match.analysis;
    assert.ok(analysis);
    assert.ok(analysis.predictions.length > 60);
    assert.ok(!analysis.predictions.some(item => /corners|cards/i.test(item.market)));
    assert.equal(new Set(analysis.predictions.map(item => item.id)).size, analysis.predictions.length);
    analysis.predictions.forEach((item, index) => {
      assert.ok(item.probability >= 0 && item.probability <= 1);
      assert.ok(!index || item.probability <= analysis.predictions[index - 1].probability);
    });
  }
  assert.deepEqual(enrich(demo), enrich(demo));
});

test("complementary markets add to one and refunds are distinct", () => {
  const analysis = enrich(demo).analysis!;
  const get = (id: string) => analysis.predictions.find(p => p.id === id)!;
  near(get("home").probability + get("draw").probability + get("away").probability, 1);
  near(get("1x").probability, get("home").probability + get("draw").probability);
  near(get("dnb-h").probability + get("dnb-a").probability + get("dnb-h").push!, 1);
  near(get("btts-y").probability + get("btts-n").probability, 1);
  near(get("ah-0-1").probability + get("ah-1--1").probability + get("ah-0-1").push!, 1);
  for (const n of [.5, 1.5, 2.5, 3.5, 4.5]) {
    near(get(`goals-o${n}`).probability + get(`goals-u${n}`).probability, 1);
  }
  near(get("fh-h").probability + get("fh-d").probability + get("fh-a").probability, 1);
});

test("point-in-time forecasts ignore same-day and future results and gate thin data", () => {
  const input = ["en.1", "2025-05-01", "Arsenal FC", "Chelsea FC"] as const;
  const previous = archive.filter(result => result.date < input[1]);
  assert.deepEqual(estimate(archive, ...input), estimate(previous, ...input));
  assert.equal(estimate([], ...input), null);
  const sourceWithoutHalves = archive.map(result => ({ ...result, half: null }));
  const analysis = analyse(sourceWithoutHalves, ...input, ["Arsenal", "Chelsea"]);
  assert.ok(analysis);
  assert.ok(!analysis.predictions.some(item => item.market.startsWith("Half") || item.market.startsWith("First-half")));
});

test("historical backtest reports real held-out results and calibration sample counts", () => {
  const data = backtest();
  assert.ok(data.count > 1500);
  assert.ok(data.correct > 0 && data.correct < data.count);
  assert.ok(data.brier > 0 && data.brier < 2);
  assert.equal(data.calibration.reduce((n, item) => n + item.n, 0), data.count);
  assert.ok(data.rows.every(item => item.hit === (item.predicted === item.actual)));
});

test("published fixtures preserve missing times, final scores and stable IDs after a reschedule", async () => {
  const { parseOpenFootball } = await import("../src/lib/openfootball");
  const sample = {
    matches: [
      { date: "2026-12-19", team1: "Arsenal FC", team2: "New Club" },
      { date: "2026-12-20", time: "14:00", team1: "Other Club", team2: "Chelsea FC", score: [0, 0] },
      { date: "2026-12-21", time: "20:00", team1: "Third Club", team2: "Chelsea FC", score: { ft: [1, 3], ht: [0, 2] } },
      { date: "2026-12-22", team1: "Third Club", team2: "Arsenal FC", status: "postponed" },
    ],
  };
  const parsed = parseOpenFootball(sample, 2026, "en.1");
  assert.equal(parsed.fixtures[0].kickoff, null);
  assert.equal(parsed.fixtures[1].kickoff, "2026-12-20T14:00:00.000Z");
  assert.deepEqual(parsed.results.map(result => ({ score: result.score, half: result.half })), [
    { score: [0, 0], half: null },
    { score: [1, 3], half: [0, 2] },
  ]);
  assert.equal(parsed.fixtures[3].status, "postponed");
  const rescheduled = parseOpenFootball({
    matches: [{ ...sample.matches[0], date: "2027-01-20", time: "19:45" }],
  }, 2026, "en.1");
  assert.equal(rescheduled.fixtures[0].id, parsed.fixtures[0].id);
  assert.equal(rescheduled.fixtures[0].kickoff, "2027-01-20T19:45:00.000Z");
  assert.throws(() => parseOpenFootball({ matches: [sample.matches[0], sample.matches[0]] }, 2026, "en.1"), /Duplicate pairing/);
});

test("published kickoff conversion handles daylight saving and UTC date rollover", async () => {
  const { kickoffInUtc, parseOpenFootball } = await import("../src/lib/openfootball");
  assert.equal(kickoffInUtc("2026-08-22", "15:00", "en.1"), "2026-08-22T14:00:00.000Z");
  assert.equal(kickoffInUtc("2026-08-22", "15:00", "es.1"), "2026-08-22T13:00:00.000Z");
  assert.equal(kickoffInUtc("2026-12-19", "15:00", "es.1"), "2026-12-19T14:00:00.000Z");
  assert.equal(kickoffInUtc("2026-03-29", "02:30", "es.1"), null);
  assert.equal(kickoffInUtc("2026-02-30", "15:00", "en.1"), null);
  assert.equal(kickoffInUtc("2026-08-22", "25:00", "en.1"), null);
  const { fixtures } = parseOpenFootball({
    matches: [{ date: "2026-08-22", time: "00:15", team1: "Club A", team2: "Club B" }],
  }, 2026, "es.1");
  assert.equal(fixtures[0].date, "2026-08-21");
});

test("the Premier League archive corrects dates before calendar grouping without changing fixture IDs", async () => {
  const { parseOpenFootball } = await import("../src/lib/openfootball");
  const { parsePremierLeagueKickoffs, reconcileKickoff } = await import("../src/lib/premier-league");
  const openfootball = parseOpenFootball({
    matches: [
      { date: "2026-12-19", time: "15:00", team1: "Arsenal FC", team2: "Manchester United FC" },
      { date: "2026-12-19", time: "15:00", team1: "Tottenham Hotspur FC", team2: "Arsenal FC" },
      { date: "2026-09-19", time: "12:30", team1: "Manchester United FC", team2: "Arsenal FC", score: [0, 1] },
    ],
  }, 2026, "en.1");
  const clubs = 'id,name\n1,Arsenal\n2,Man Utd\n3,Spurs\n';
  const archive = 'team_h,team_a,kickoff_time,provisional_start_time\n' +
    '1,2,2026-12-20T16:30:00Z,False\n3,1,2026-12-19T12:30:00Z,True\n';
  const kickoffs = parsePremierLeagueKickoffs(archive, clubs);
  const [scheduled, provisional, played] = openfootball.fixtures;
  const corrected = reconcileKickoff(scheduled, kickoffs);
  assert.equal(corrected.date, "2026-12-20");
  assert.equal(corrected.kickoff, "2026-12-20T16:30:00.000Z");
  assert.equal(corrected.timingSource, "fpl-archive");
  assert.equal(corrected.id, scheduled.id);
  assert.equal(reconcileKickoff(provisional, kickoffs).kickoff, null);
  assert.equal(reconcileKickoff(scheduled).timingSource, "provisional");
  assert.equal(reconcileKickoff(scheduled).kickoff, null);
  assert.equal(reconcileKickoff(played, kickoffs), played);
  assert.throws(() => parsePremierLeagueKickoffs(archive + '1,2,2026-12-20T16:30:00Z,False\n', clubs), /Duplicate club pairing/);
});
