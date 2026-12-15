import { createHash } from "node:crypto";
import { TZDate } from "@date-fns/tz";
import { z } from "zod";
import { isCalendarDate, utcDate } from "./dates";
import type { FixtureTiming, Result, Scores } from "./types";

const zones: Record<string, string> = {
  "en.1": "Europe/London",
  "es.1": "Europe/Madrid",
  "de.1": "Europe/Berlin",
  "it.1": "Europe/Rome",
  "fr.1": "Europe/Paris",
};

const score = z.tuple([z.number().int().nonnegative(), z.number().int().nonnegative()]);
const sourceSchema = z.object({
  matches: z.array(z.object({
    date: z.iso.date(),
    time: z.string().optional(),
    team1: z.string().trim().min(1),
    team2: z.string().trim().min(1),
    score: z.union([score, z.object({ ft: score.optional(), ht: score.optional() })]).optional(),
    status: z.string().optional(),
  })),
});

export type PublishedFixture = {
  id: string;
  leagueId: string;
  date: string;
  kickoff: string | null;
  timingSource?: FixtureTiming;
  home: string;
  away: string;
  score?: Scores;
  status?: string;
};

export function seasonStart(date: string) {
  return Number(date.slice(0, 4)) - Number(date.slice(5, 7) < "08");
}

export function kickoffInUtc(date: string, time: string | undefined, leagueId: string) {
  if (!time || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) || !zones[leagueId] || !isCalendarDate(date)) return null;
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const local = new TZDate(year, month - 1, day, hour, minute, zones[leagueId]);
  // A time inside a daylight-saving gap does not identify a real kickoff.
  return local.getHours() === hour && local.getMinutes() === minute ? new Date(Number(local)).toISOString() : null;
}

export function parseOpenFootball(input: unknown, season: number, leagueId: string) {
  const { matches } = sourceSchema.parse(input);
  const fixtures: PublishedFixture[] = [];
  const results: Result[] = [];
  const seen = new Set<string>();

  for (const row of matches) {
    if (row.team1 === row.team2) continue;
    const hash = createHash("sha256").update(JSON.stringify([row.team1, row.team2])).digest("hex").slice(0, 20);
    const id = `of-${season}-${leagueId}-${hash}`;
    if (seen.has(id)) throw new Error("Duplicate pairing in OpenFootball schedule");
    seen.add(id);
    const fullTime = Array.isArray(row.score) ? row.score : row.score?.ft;
    const half = Array.isArray(row.score) ? null : row.score?.ht ?? null;
    const kickoff = kickoffInUtc(row.date, row.time, leagueId);
    const date = kickoff ? utcDate(new Date(kickoff)) : row.date;
    const status = row.status?.trim();
    fixtures.push({ id, leagueId, date, kickoff, home: row.team1, away: row.team2, score: fullTime, status });
    if (fullTime && !status) {
      results.push({
        league: leagueId, date, home: row.team1, away: row.team2, score: fullTime,
        half: half && half.every((goals, i) => goals <= fullTime[i]) ? half : null,
      });
    }
  }

  return { fixtures, results };
}

export async function readOpenFootball(season: number, leagueId: string) {
  if (!zones[leagueId]) throw new Error("Unsupported competition");
  const label = `${season}-${String(season + 1).slice(-2)}`;
  const response = await fetch(`https://raw.githubusercontent.com/openfootball/football.json/master/${label}/${leagueId}.json`, {
    next: { revalidate: 900 },
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`OpenFootball returned HTTP ${response.status}`);
  return parseOpenFootball(await response.json(), season, leagueId);
}
