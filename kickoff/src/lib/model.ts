import type { Analysis, Prediction, Result, Scores, TeamStats } from "./types";

export const markets = [
  "Match result", "Double chance", "Draw no bet", "Total goals", "Both teams to score",
  "Team goals", "Half goals", "Correct score", "First-half result", "Clean sheets", "Asian handicap",
] as const;

type Event = (home: number, away: number) => boolean;
type Grid = (event: Event) => number;
const mean = (sum: number, n: number, fallback: number, prior = 0) =>
  n + prior ? (sum + prior * fallback) / (n + prior) : fallback;

export function poisson(lambda: number) {
  const probabilities = [Math.exp(-lambda)];
  // At the model's rate cap of 4.4 the remaining tail is < 1e-10.
  for (let goals = 1; goals <= 24; goals++) probabilities.push(probabilities[goals - 1] * lambda / goals);
  const mass = probabilities.reduce((sum, p) => sum + p, 0);
  return probabilities.map(p => p / mass);
}

function scoreGrid(expected: Scores): Grid {
  const [home, away] = expected.map(poisson);
  return event => {
    let probability = 0;
    for (let h = 0; h < home.length; h++) {
      for (let a = 0; a < away.length; a++) {
        if (event(h, a)) probability += home[h] * away[a];
      }
    }
    return Math.max(0, Math.min(1, probability));
  };
}

function teamRecord(results: Result[], side: "home" | "away", team: string, attackPrior: number, defencePrior: number) {
  const isHome = side === "home";
  const venue = results.filter(r => r[side] === team).slice(-24);
  const recent = results.filter(r => r.home === team || r.away === team).slice(-10).reverse();
  const scores = recent.map(({ home, score }) => home === team ? score : [score[1], score[0]] as Scores);
  const average = (entries: Scores[], index: 0 | 1, fallback: number) =>
    mean(entries.reduce((sum, row) => sum + row[index], 0), entries.length, fallback, 4);
  const formFor = (entries: Scores[]): Scores => [
    average(entries, 0, attackPrior), average(entries, 1, defencePrior),
  ];
  const lastFive = formFor(scores.slice(0, 5));
  const lastTen = formFor(scores);
  const goalsFor = venue.reduce((sum, r) => sum + r.score[isHome ? 0 : 1], 0);
  const goalsAgainst = venue.reduce((sum, r) => sum + r.score[isHome ? 1 : 0], 0);
  const attack = .68 * mean(goalsFor, venue.length, attackPrior, 7) + .20 * lastTen[0] + .12 * lastFive[0];
  const defence = .68 * mean(goalsAgainst, venue.length, defencePrior, 7) + .20 * lastTen[1] + .12 * lastFive[1];
  const stats: TeamStats = {
    form: scores.slice(0, 5).map(([forGoals, against]) => forGoals === against ? "D" : forGoals > against ? "W" : "L"),
    goalsFor: mean(goalsFor, venue.length, 0),
    goalsAgainst: mean(goalsAgainst, venue.length, 0),
    played: venue.length,
    lastFive, lastTen,
  };
  return { attack, defence, stats, recentCount: recent.length };
}

export function estimate(results: Result[], league: string, date: string, homeName: string, awayName: string) {
  // Use a strict date cutoff, including for rescheduled matches and backtests.
  const cutoff = new Date(date.slice(0, 10) + "T00:00:00Z").getTime();
  const windowStart = new Date(cutoff - 730 * 86400000).toISOString().slice(0, 10);
  const previous = results.filter(r => r.league === league && r.date < date.slice(0, 10));
  const current = previous.filter(r => r.date >= windowStart);
  const archiveFallback = current.length < 45;
  const sample = (archiveFallback ? previous : current).slice(-760);
  if (sample.length < 45) return null;
  const leagueHome = mean(sample.reduce((sum, r) => sum + r.score[0], 0), sample.length, 1.5, 20);
  const leagueAway = mean(sample.reduce((sum, r) => sum + r.score[1], 0), sample.length, 1.2, 20);
  const home = teamRecord(sample, "home", homeName, leagueHome, leagueAway);
  const away = teamRecord(sample, "away", awayName, leagueAway, leagueHome);
  if (home.recentCount < 5 || away.recentCount < 5) return null;

  const headToHead = sample.filter(r =>
    (r.home === homeName && r.away === awayName) || (r.home === awayName && r.away === homeName),
  ).slice(-5).reverse();
  const direct = headToHead.filter(r => r.home === homeName);
  const baseline: Scores = [home.attack * away.defence / leagueHome, away.attack * home.defence / leagueAway];
  const expected = baseline.map((rate, side) =>
    Math.max(.2, Math.min(4.4, mean(direct.reduce((sum, r) => sum + r.score[side], 0), direct.length, rate, 30))),
  ) as Scores;
  const halves = sample.filter(r => r.half);
  const split = halves.length < 40 ? null : mean(
    halves.reduce((sum, r) => sum + r.half![0] + r.half![1], 0),
    halves.reduce((sum, r) => sum + r.score[0] + r.score[1], 0), .45, 25,
  );
  return { expected, split, home: home.stats, away: away.stats, headToHead, sampleSize: sample.length };
}

export function resultProbabilities(expected: Scores) {
  const grid = scoreGrid(expected);
  return [grid((h, a) => h > a), grid((h, a) => h === a), grid((h, a) => h < a)] as const;
}

export function analyse(
  results: Result[], league: string, date: string, homeName: string, awayName: string,
  labels: [string, string],
): Analysis | null {
  const stats = estimate(results, league, date, homeName, awayName);
  if (!stats) return null;
  const [home, away] = labels;
  const { expected, split } = stats;
  const predictions: Prediction[] = [];
  const add = (id: string, market: string, label: string, grid: Grid, event: Event, explanation: string, push?: Event) => {
    const probability = grid(event);
    const refundable = push ? grid(push) : undefined;
    predictions.push({
      id, market, label, probability, push: refundable,
      explanation: refundable ? explanation + " Draws or exact handicap ties are counted separately as refunds when applicable." : explanation,
    });
  };
  const full = scoreGrid(expected);
  const homeWins: Event = (h, a) => h > a;
  const awayWins: Event = (h, a) => h < a;
  const draw: Event = (h, a) => h === a;
  const goalText = `The model projects ${expected[0].toFixed(2)} goals for ${home} and ${expected[1].toFixed(2)} for ${away} from scoring records, recent form and league averages.`;
  add("home", "Match result", `${home} to win`, full, homeWins, goalText);
  add("draw", "Match result", "Draw", full, draw, goalText);
  add("away", "Match result", `${away} to win`, full, awayWins, goalText);
  add("1x", "Double chance", `${home} or draw`, full, (h, a) => h >= a, "Combines the probability of a home win with the probability of a draw. " + goalText);
  add("x2", "Double chance", `${away} or draw`, full, (h, a) => a >= h, "Combines the probability of an away win with the probability of a draw. " + goalText);
  add("12", "Double chance", "Either team to win", full, (h, a) => h !== a, "Combines home and away win probabilities. " + goalText);
  add("dnb-h", "Draw no bet", `${home} · draw no bet`, full, homeWins, goalText, draw);
  add("dnb-a", "Draw no bet", `${away} · draw no bet`, full, awayWins, goalText, draw);
  const totals = (key: string, market: string, label: string, thresholds: number[], grid: Grid, tally: (h: number, a: number) => number, basis: string) => {
    for (const threshold of thresholds) {
      add(`${key}-o${threshold}`, market, `Over ${threshold} ${label}`, grid, (h, a) => tally(h, a) > threshold, basis);
      add(`${key}-u${threshold}`, market, `Under ${threshold} ${label}`, grid, (h, a) => tally(h, a) < threshold, basis);
    }
  };
  totals("goals", "Total goals", "goals", [.5, 1.5, 2.5, 3.5, 4.5], full, (h, a) => h + a, goalText);
  add("btts-y", "Both teams to score", "Both teams to score", full, (h, a) => h > 0 && a > 0, goalText);
  add("btts-n", "Both teams to score", "At least one team fails to score", full, (h, a) => h === 0 || a === 0, goalText);
  totals("hg", "Team goals", `${home} goals`, [.5, 1.5, 2.5], full, h => h, goalText);
  totals("ag", "Team goals", `${away} goals`, [.5, 1.5, 2.5], full, (_, a) => a, goalText);
  add("cs-h", "Clean sheets", `${home} clean sheet`, full, (_, a) => a === 0, goalText);
  add("cs-a", "Clean sheets", `${away} clean sheet`, full, h => h === 0, goalText);
  for (let h = 0; h <= 5; h++) {
    for (let a = 0; a <= 5; a++) add(`score-${h}-${a}`, "Correct score", `Correct score · ${h}–${a}`, full, (x, y) => x === h && y === a, goalText);
  }
  for (const handicap of [-1.5, -1, -.5, .5, 1, 1.5]) {
    const line = handicap > 0 ? `+${handicap}` : String(handicap);
    for (const [side, team] of [[0, home], [1, away]] as const) {
      const margin = (h: number, a: number) => (side === 0 ? h - a : a - h) + handicap;
      add(`ah-${side}-${handicap}`, "Asian handicap", `${team} ${line}`, full, (h,a) => margin(h,a) > 0, goalText, Number.isInteger(handicap) ? (h,a) => margin(h,a) === 0 : undefined);
    }
  }
  if (split !== null) {
    const first = scoreGrid(expected.map(x => x * split) as Scores);
    const second = scoreGrid(expected.map(x => x * (1 - split)) as Scores);
    const basis = `${Math.round(split * 100)}% of goals in the historical league sample were scored before half-time. ` + goalText;
    totals("fh", "Half goals", "first-half goals", [.5, 1.5, 2.5], first, (h, a) => h + a, basis);
    totals("sh", "Half goals", "second-half goals", [.5, 1.5, 2.5], second, (h, a) => h + a, basis);
    add("fh-h", "First-half result", `${home} to lead at half-time`, first, homeWins, basis);
    add("fh-d", "First-half result", "Half-time draw", first, draw, basis);
    add("fh-a", "First-half result", `${away} to lead at half-time`, first, awayWins, basis);
  }
  return { ...stats, split: split ?? 0, predictions: predictions.sort((a, b) => b.probability - a.probability) };
}
