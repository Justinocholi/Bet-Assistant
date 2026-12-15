import "server-only";
import { createClient } from "@supabase/supabase-js";
import { connection } from "next/server";
import { z } from "zod";
import { archive, demoFixtures, enrich, leagues, teams, type Match } from "./football";
import { isCalendarDate, offsetDate, utcDate } from "./dates";
import { readOpenFootball, seasonStart, type PublishedFixture } from "./openfootball";
import { readPremierLeagueKickoffs, reconcileKickoff } from "./premier-league";
import type { FixtureSource, Result, Team } from "./types";

const rowSchema = z.object({
  id: z.string().regex(/^[a-zA-Z0-9_-]+$/),
  league_id: z.string(),
  home_id: z.string(),
  away_id: z.string(),
  kickoff: z.iso.datetime({ offset: true }),
  injuries: z.array(z.string()).nullable(),
}).refine(row => row.home_id !== row.away_id &&
  teams[row.home_id]?.leagueId === row.league_id && teams[row.away_id]?.leagueId === row.league_id);

type Schedule = { matches: Match[]; provider: FixtureSource; notice?: string; resultsThrough?: string };

const clubs = new Map(Object.values(teams).map(team => [team.sourceName, team]));

function club(name: string, leagueId: string): Team {
  return clubs.get(name) ?? { id: name, sourceName: name, name, crest: null, leagueId };
}

function withPublishedResults(results: Result[], today: string) {
  const unique = new Map<string, Result>();
  for (const row of [...archive, ...results]) {
    if (row.date < today) unique.set(JSON.stringify([row.league, row.date, row.home, row.away]), row);
  }
  return [...unique.values()].sort((a, b) => a.date.localeCompare(b.date));
}

function publishedMatch(fixture: PublishedFixture, results: Result[], today: string): Match {
  const { home: homeName, away: awayName, ...data } = fixture;
  const home = club(homeName, data.leagueId);
  const away = club(awayName, data.leagueId);
  // Don't surface any score against a future date even if an upstream row includes one.
  const score = data.date <= today && !data.status ? data.score : undefined;
  return {
    ...enrich({ ...data, score, source: "openfootball", homeId: home.id, awayId: away.id }, home, away, results),
    resultUnavailable: data.date < today && !score && !data.status,
  };
}

async function readCalendar(season: number, leagueId: string, withSchedule: boolean) {
  const [data, footballTimes] = await Promise.all([
    readOpenFootball(season, leagueId),
    withSchedule && leagueId === "en.1" ? readPremierLeagueKickoffs(season).catch(() => undefined) : undefined,
  ]);
  return withSchedule ? {
    ...data, fixtures: data.fixtures.map(fixture => reconcileKickoff(fixture, footballTimes)),
  } : data;
}

async function publishedSchedule(start: string, end: string, today: string): Promise<Schedule> {
  const first = seasonStart(start);
  const last = seasonStart(end);
  if (first < 2022 || last > seasonStart(today) + 1) {
    return { matches: [], provider: "openfootball", notice: "No published season is available for this date." };
  }
  const seasons = Array.from({ length: last - first + 2 }, (_, i) => first - 1 + i);
  const feeds = await Promise.all(leagues.map(async league => {
    const files = await Promise.allSettled(seasons.map(season => readCalendar(season, league.id, season >= first)));
    const results: Result[] = [];
    const fixtures: PublishedFixture[] = [];
    let missingSchedule = false;
    files.forEach((file, index) => {
      if (file.status === "rejected") {
        if (seasons[index] >= first) missingSchedule = true;
        return;
      }
      results.push(...file.value.results);
      fixtures.push(...file.value.fixtures.filter(match => match.date >= start && match.date <= end));
    });
    const history = withPublishedResults(results, today);
    return {
      missing: missingSchedule ? league.name : undefined,
      matches: fixtures.map(fixture => publishedMatch(fixture, history, today)),
      resultsThrough: results.filter(row => row.date < today).map(row => row.date).sort().at(-1),
    };
  }));

  const missing = feeds.flatMap(feed => feed.missing ? [feed.missing] : []);
  const notice = missing.length
    ? `The published schedule could not be loaded for ${missing.join(", ")} for some or all of the selected dates.`
    : undefined;
  const matches = feeds.flatMap(feed => feed.matches)
    .sort((a, b) => (a.kickoff ?? a.date + "T99").localeCompare(b.kickoff ?? b.date + "T99"));
  return { provider: "openfootball", matches, notice, resultsThrough: feeds.flatMap(feed => feed.resultsThrough ?? []).sort().at(-1) };
}

function supabaseConfig() {
  return { url: process.env.SUPABASE_URL, key: process.env.SUPABASE_PUBLISHABLE_KEY };
}

function makeSupabase(url: string, key: string) {
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store", signal: AbortSignal.timeout(4500) }) },
  });
}

const fixtureColumns = "id,league_id,home_id,away_id,kickoff,injuries";

function fromSupabase(row: z.infer<typeof rowSchema>) {
  return enrich({
    id: row.id, leagueId: row.league_id, homeId: row.home_id, awayId: row.away_id,
    date: utcDate(new Date(row.kickoff)), kickoff: row.kickoff, injuries: row.injuries ?? [], source: "supabase",
  });
}

async function getSchedule(start: string, end: string, today: string): Promise<Schedule> {
  if (process.env.KICKOFF_FIXTURES_SOURCE === "demo") {
    return { provider: "demo", matches: demoFixtures(today).filter(fixture => fixture.date >= start && fixture.date <= end).map(fixture => enrich(fixture)) };
  }

  const { url, key } = supabaseConfig();
  if (!url && !key) return publishedSchedule(start, end, today);

  try {
    if (!url || !key) throw new Error("Incomplete Supabase settings");
    const { data, error } = await makeSupabase(url, key).from("kickoff_fixtures").select(fixtureColumns)
      .gte("kickoff", start + "T00:00:00Z").lt("kickoff", offsetDate(end, 1) + "T00:00:00Z").order("kickoff").limit(500);
    if (error) throw error;
    return { provider: "supabase", matches: z.array(rowSchema).parse(data).map(fromSupabase) };
  } catch {
    const schedule = await publishedSchedule(start, end, today);
    return {
      ...schedule,
      notice: ["Supabase fixtures are unavailable. Using the published OpenFootball schedule.", schedule.notice].filter(Boolean).join(" "),
    };
  }
}

export async function getDashboard(selected?: unknown) {
  await connection();
  const asOf = Date.now();
  const today = utcDate(new Date(asOf));
  const date = isCalendarDate(selected) ? selected : today;
  const schedule = await getSchedule(offsetDate(date, -2), offsetDate(date, 4), today);
  return { ...schedule, today, date, asOf };
}

export async function getMatch(id: string) {
  await connection();
  const today = utcDate();
  const demoDate = /^demo-(\d{4}-\d{2}-\d{2})-/.exec(id)?.[1];
  if (isCalendarDate(demoDate)) {
    for (let offset = -4; offset <= 2; offset++) {
      const fixture = demoFixtures(offsetDate(demoDate, offset)).find(item => item.id === id);
      if (fixture) return enrich(fixture);
    }
    return undefined;
  }

  const published = /^of-(\d{4})-([a-z]{2}\.1)-[a-f0-9]{20}$/.exec(id);
  if (published) {
    const [, year, league] = published;
    const season = Number(year);
    if (season < 2022 || season > seasonStart(today) + 1 || !leagues.some(item => item.id === league)) return undefined;
    const [current, previous] = await Promise.allSettled([
      readCalendar(season, league, true), readOpenFootball(season - 1, league),
    ]);
    if (current.status === "rejected") return undefined;
    const fixture = current.value.fixtures.find(row => row.id === id);
    if (!fixture) return undefined;
    const results = withPublishedResults([...current.value.results, ...(previous.status === "fulfilled" ? previous.value.results : [])], today);
    return publishedMatch(fixture, results, today);
  }

  const { url, key } = supabaseConfig();
  if (!url || !key || !/^[a-zA-Z0-9_-]+$/.test(id)) return undefined;
  try {
    const { data, error } = await makeSupabase(url, key).from("kickoff_fixtures").select(fixtureColumns).eq("id", id).maybeSingle();
    return error || !data ? undefined : fromSupabase(rowSchema.parse(data));
  } catch {
    return undefined;
  }
}
