-- Apply in a Supabase project only if you want to supply your own schedule.
-- Insert fixtures through the project SQL editor or a trusted server-side job.
create table if not exists public.kickoff_fixtures (
  id text primary key check (id ~ '^[A-Za-z0-9_-]+$'),
  league_id text not null,
  home_id text not null,
  away_id text not null check (away_id <> home_id),
  kickoff timestamptz not null,
  injuries text[] not null default '{}'
);

create index if not exists kickoff_fixtures_kickoff_idx on public.kickoff_fixtures (kickoff);

alter table public.kickoff_fixtures enable row level security;
revoke all on public.kickoff_fixtures from anon, authenticated;
grant select on public.kickoff_fixtures to anon;
drop policy if exists "Read public schedule" on public.kickoff_fixtures;
create policy "Read public schedule" on public.kickoff_fixtures for select to anon using (true);
