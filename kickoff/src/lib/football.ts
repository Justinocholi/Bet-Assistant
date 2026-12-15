import { offsetDate, percent } from "./dates";
import leaguesData from "../data/leagues.json";
import teamsData from "../data/teams.json";
import rawResults from "../data/results.json";
import { analyse, estimate, resultProbabilities } from "./model";
import type { Analysis, Fixture, League, Result, Scores, Team } from "./types";

export const leagues: League[] = leaguesData;
export const teams: Record<string, Team> = teamsData;
export const archive: Result[] = rawResults.map(row => {
  const [league, date, home, away, hg, ag, half] = row;
  return { league, date, home, away, score: [hg, ag], half } as Result;
});

const schedule: Record<number, [string, string, string][]> = {
  [-2]: [["en4", "en10", "17:30"], ["fr1", "fr4", "20:00"]],
  [-1]: [["en6", "en9", "18:00"], ["it1", "it4", "20:45"], ["es3", "es5", "21:00"]],
  0: [
    ["en1", "en2", "15:00"], ["en3", "en4", "17:30"], ["en5", "en6", "19:45"],
    ["es1", "es2", "18:30"], ["es3", "es4", "20:00"], ["de1", "de2", "16:30"],
    ["it1", "it2", "19:45"], ["fr1", "fr2", "20:15"],
  ],
  1: [["en7", "en8", "16:30"], ["es5", "es6", "18:00"], ["it3", "it4", "19:45"], ["fr3", "fr4", "20:15"]],
  2: [["en9", "en10", "18:30"], ["de3", "de4", "19:00"], ["es2", "es4", "20:00"]],
  3: [["en2", "en3", "18:30"], ["it4", "it1", "19:45"], ["es6", "es1", "20:00"]],
  4: [["en6", "en7", "15:00"], ["de4", "de1", "17:30"], ["fr2", "fr3", "20:00"]],
};

export function demoFixtures(today: string): Fixture[] {
  return Object.entries(schedule).flatMap(([offset, fixtures]) => {
    const date = offsetDate(today, +offset);
    return fixtures.map(([homeId, awayId, time]) => ({
      id: `demo-${date}-${homeId}-${awayId}`,
      leagueId: teams[homeId].leagueId, homeId, awayId, date,
      kickoff: `${date}T${time}:00Z`, source: "demo" as const,
    }));
  }).sort((a,b) => (a.kickoff ?? a.date).localeCompare(b.kickoff ?? b.date));
}

export type Match = Fixture & { home: Team; away: Team; league: League; analysis: Analysis | null; resultsThrough?: string; resultUnavailable?: boolean };

export function enrich(fixture: Fixture, home = teams[fixture.homeId], away = teams[fixture.awayId], results = archive): Match {
  const league = leagues.find(league => league.id === fixture.leagueId)!;
  const resultsThrough = results.findLast(row => row.league === fixture.leagueId && row.date < fixture.date)?.date;
  const analysis = !fixture.status && analyse(results, league.id, fixture.date, home.sourceName, away.sourceName, [home.name, away.name]);
  return { ...fixture, home, away, league, analysis: analysis || null, resultsThrough };
}

const resultName = (index: number) => ["Home win", "Draw", "Away win"][index];

function evaluateArchive() {
  const bins = Array.from({ length: 10 }, (_, i) => ({ i, n: 0, hit: 0, forecast: 0 }));
  const sample = archive.filter(result => result.date >= "2024-08-01");
  let correct = 0;
  let brier = 0;
  let count = 0;
  const rows: { key: string; date: string; home: string; away: string; league: string; score: Scores; predicted: string; actual: string; probability: number; hit: boolean }[] = [];

  for (const result of sample) {
    const stats = estimate(archive, result.league, result.date, result.home, result.away);
    if (!stats) continue;
    const probs = resultProbabilities(stats.expected);
    const best = probs.indexOf(Math.max(...probs));
    const actual = result.score[0] === result.score[1] ? 1 : result.score[0] > result.score[1] ? 0 : 2;
    const hit = best === actual;
    const probability = probs[best];
    const bin = bins[Math.min(9, Math.floor(probability * 10))];
    bin.n++;
    bin.hit += Number(hit);
    bin.forecast += probability;
    count++;
    correct += Number(hit);
    brier += probs.reduce((sum, p, index) => sum + (p - Number(index === actual)) ** 2, 0);
    rows.push({
      key: `${result.date}:${result.home}:${result.away}`, date: result.date,
      home: result.home, away: result.away, league: result.league, score: result.score,
      predicted: resultName(best), actual: resultName(actual), probability, hit,
    });
  }

  const calibration = bins.filter(bin => bin.n).map(bin => ({
    band: `${bin.i * 10}–${(bin.i + 1) * 10}%`, forecast: percent(bin.forecast / bin.n), observed: percent(bin.hit / bin.n), n: bin.n,
  }));
  const calibrationError = count ? bins.reduce((error, bin) => error + Math.abs(bin.hit - bin.forecast), 0) / count : 0;
  return { count, correct, brier: count ? brier / count : 0, calibration, calibrationError, rows: rows.reverse().slice(0, 120) };
}

let evaluation: ReturnType<typeof evaluateArchive> | undefined;
export function backtest() {
  return evaluation ??= evaluateArchive();
}
