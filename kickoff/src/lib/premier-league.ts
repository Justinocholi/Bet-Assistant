import { parse } from "csv-parse/sync";
import { z } from "zod";
import { utcDate } from "./dates";
import type { PublishedFixture } from "./openfootball";

const aliases: Record<string, string> = {
  "brighton": "brighton & hove albion",
  "leeds": "leeds united",
  "leicester": "leicester city",
  "man city": "manchester city",
  "man utd": "manchester united",
  "newcastle": "newcastle united",
  "nott'm forest": "nottingham forest",
  "sheffield utd": "sheffield united",
  "spurs": "tottenham hotspur",
  "west ham": "west ham united",
  "wolves": "wolverhampton wanderers",
};

function normalizeClub(name: string) {
  const normalized = name.toLowerCase().replace(/^afc /, "").replace(/ (afc|fc)$/, "");
  return aliases[normalized] ?? normalized;
}

const clubRows = z.array(z.object({ id: z.string().regex(/^\d+$/), name: z.string().min(1) }));
const fixtureRows = z.array(z.object({
  team_h: z.string().regex(/^\d+$/),
  team_a: z.string().regex(/^\d+$/),
  kickoff_time: z.union([z.iso.datetime({ offset: true }), z.literal("")]),
  provisional_start_time: z.enum(["True", "False"]),
}));

const pairing = (home: string, away: string) => JSON.stringify([normalizeClub(home), normalizeClub(away)]);
const csvOptions = { columns: true, skip_empty_lines: true, bom: true };
type ArchiveKickoff = { date: string; kickoff: string | null };

export function parsePremierLeagueKickoffs(fixturesCsv: string, teamsCsv: string) {
  const rows = fixtureRows.parse(parse(fixturesCsv, csvOptions));
  const clubs = new Map(clubRows.parse(parse(teamsCsv, csvOptions)).map(row => [row.id, row.name]));
  const times = new Map<string, ArchiveKickoff>();
  const seen = new Set<string>();
  for (const row of rows) {
    const home = clubs.get(row.team_h);
    const away = clubs.get(row.team_a);
    if (!home || !away || home === away) throw new Error("Invalid club pairing in the FPL archive");
    const key = pairing(home, away);
    if (seen.has(key)) throw new Error("Duplicate club pairing in the FPL archive");
    seen.add(key);
    if (!row.kickoff_time) continue;
    const instant = new Date(row.kickoff_time);
    times.set(key, {
      date: utcDate(instant),
      kickoff: row.provisional_start_time === "False" ? instant.toISOString() : null,
    });
  }
  return times;
}

export async function readPremierLeagueKickoffs(season: number) {
  const label = `${season}-${String(season + 1).slice(-2)}`;
  const base = `https://raw.githubusercontent.com/vaastav/Fantasy-Premier-League/master/data/${label}`;
  const load = async (name: string) => {
    const response = await fetch(`${base}/${name}`, {
      next: { revalidate: 900 },
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error(`FPL archive returned HTTP ${response.status}`);
    return response.text();
  };
  const [fixtures, teams] = await Promise.all([load("fixtures.csv"), load("teams.csv")]);
  return parsePremierLeagueKickoffs(fixtures, teams);
}

export function reconcileKickoff(fixture: PublishedFixture, times?: ReadonlyMap<string, ArchiveKickoff>): PublishedFixture {
  if (fixture.score || fixture.status) return fixture;
  const archived = fixture.leagueId === "en.1" ? times?.get(pairing(fixture.home, fixture.away)) : undefined;
  return {
    ...fixture,
    date: archived?.date ?? fixture.date,
    kickoff: archived?.kickoff ?? null,
    timingSource: archived?.kickoff ? "fpl-archive" : "provisional",
  };
}
