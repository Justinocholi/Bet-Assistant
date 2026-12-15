import "server-only";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { demoFixtures, enrich, teams } from "./football";
import { offsetDate, utcDate } from "./dates";
import type { Fixture } from "./types";

const rowSchema = z.object({
  id: z.string().regex(/^[a-zA-Z0-9_-]+$/),
  league_id: z.string(),
  home_id: z.string(),
  away_id: z.string(),
  kickoff: z.iso.datetime({ offset: true }),
  injuries: z.array(z.string()).nullable(),
}).refine(row => row.home_id !== row.away_id &&
  teams[row.home_id]?.leagueId === row.league_id && teams[row.away_id]?.leagueId === row.league_id);

async function getFixtures(today: string): Promise<{ fixtures: Fixture[]; provider: "demo" | "supabase"; notice?: string }> {
  const demo = () => demoFixtures(today);
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url && !key) return { fixtures: demo(), provider: "demo" };
  if (Boolean(url) !== Boolean(key)) return { fixtures: demo(), provider: "demo", notice: "Supabase settings are incomplete. Showing demo fixtures." };

  try {
    const supabase = createClient(url!, key!, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store", signal: AbortSignal.timeout(4500) }) },
    });
    const { data, error } = await supabase.from("kickoff_fixtures").select("id,league_id,home_id,away_id,kickoff,injuries")
      .gte("kickoff", offsetDate(today, -2) + "T00:00:00Z")
      .lt("kickoff", offsetDate(today, 5) + "T00:00:00Z").order("kickoff").limit(500);
    if (error) throw error;
    const rows = z.array(rowSchema).parse(data);
    return {
      provider: "supabase",
      fixtures: rows.map(row => ({ id: row.id, leagueId: row.league_id, homeId: row.home_id, awayId: row.away_id, kickoff: row.kickoff, injuries: row.injuries ?? [], source: "supabase" })),
    };
  } catch {
    return { fixtures: demo(), provider: "demo", notice: "Supabase fixtures are unavailable. Showing demo fixtures." };
  }
}

export async function getDashboard(today = utcDate()) {
  const { fixtures, provider, notice } = await getFixtures(today);
  return { matches: fixtures.map(enrich), today, provider, asOf: Date.now(), notice };
}

export async function getMatch(id: string) {
  const demoDate = /^demo-(\d{4}-\d{2}-\d{2})-/.exec(id)?.[1];
  const today = utcDate();
  const data = await getDashboard(today);
  const current = data.matches.find(match => match.id === id);
  if (current || !demoDate || data.provider !== "demo") return current;
  // Keep shared demo links usable over time by checking each known day offset.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(demoDate) || Number.isNaN(Date.parse(demoDate))) return undefined;
  for (let offset = -4; offset <= 2; offset++) {
    const fixture = demoFixtures(offsetDate(demoDate, offset)).find(item => item.id === id);
    if (fixture) return enrich(fixture);
  }
}
