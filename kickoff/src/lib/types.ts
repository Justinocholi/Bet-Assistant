export type Team = { id: string; name: string; sourceName: string; leagueId: string; crest: string | null };
export type League = { id: string; name: string; country: string; flag: string };
export type Scores = [number, number];
export type Result = { league: string; date: string; home: string; away: string; score: Scores; half: Scores | null };
export type FixtureSource = "demo" | "supabase" | "openfootball";
export type Fixture = {
  id: string;
  leagueId: string;
  homeId: string;
  awayId: string;
  date: string;
  kickoff: string | null;
  source: FixtureSource;
  score?: Scores;
  status?: string;
  injuries?: string[];
};
export type Prediction = { id: string; market: string; label: string; probability: number; push?: number; explanation: string };
export type TeamStats = { form: string[]; goalsFor: number; goalsAgainst: number; played: number; lastFive: Scores; lastTen: Scores };
export type Analysis = {
  predictions: Prediction[];
  expected: Scores;
  split: number;
  home: TeamStats;
  away: TeamStats;
  headToHead: Result[];
  sampleSize: number;
};
