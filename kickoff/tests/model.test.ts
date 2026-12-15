import assert from "node:assert/strict";
import test from "node:test";
import { archive, backtest, demoFixtures, enrich } from "../src/lib/football";
import { analyse, estimate, poisson, resultProbabilities } from "../src/lib/model";

const near = (value: number, expected: number) => assert.ok(Math.abs(value - expected) < 1e-9, `${value} != ${expected}`);
const date = "2026-12-15";
const demo = demoFixtures(date).find(match => match.homeId === "en1" && match.kickoff.startsWith(date))!;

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
