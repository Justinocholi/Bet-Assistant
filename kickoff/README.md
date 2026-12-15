# Kickoff

Kickoff is a mobile-first football dashboard. Each fixture leads with its highest calculated probability across the supported markets. Expand a card to see the alternatives in descending order or choose a market to compare similar events. Probabilities describe how often an event is expected to occur. Betting value would additionally require market odds, vig adjustment and model uncertainty.

## Run locally

Use Node.js 20.9 or later. This app lives in `kickoff/` within the Bet-Assistant repository.

```bash
cd kickoff
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). If that port is already in use, run `npm run dev -- --port 3001`. The default OpenFootball calendar needs outbound HTTPS access to `raw.githubusercontent.com`. It requires no API key or database. In a proxied Node.js 24+ environment, set `NODE_USE_ENV_PROXY=1` so Node uses the configured proxy. For offline use, set `KICKOFF_FIXTURES_SOURCE=demo`.

```bash
npm test             # model invariants and historical backtest
npm run typecheck    # TypeScript
npm run build        # production build
npx playwright install chromium
npm run test:e2e     # desktop and mobile Chromium
```

To run the end-to-end suite with an installed Chromium, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to its executable. Set `KICKOFF_TEST_URL` to reuse a running Kickoff server started with `KICKOFF_FIXTURES_SOURCE=demo`. The end-to-end suite starts its own demo server by default.

## Data and model

- **Fixtures.** OpenFootball supplies the default published calendar for the Premier League, La Liga, Bundesliga, Serie A and Ligue 1. The calendar requests the selected date's season and uses UTC both to group fixtures and display known kickoff times. For upcoming Premier League fixtures, Kickoff matches home and away teams against the [Fantasy Premier League archive](https://github.com/vaastav/Fantasy-Premier-League) and uses its kickoff date and time when available. This is an archived copy of league data. Future fixtures with no corroborated time show a provisional date and TBC, including the leagues currently sourced only from OpenFootball. OpenFootball and the FPL archive update on their own schedules. Dates and times can move, and there is no in-play feed. The server caches each league-season request for 15 minutes. A failed or unpublished schedule is disclosed without substituting fictional fixtures. Favourites are saved in the browser and fixture links use stable season and club identifiers that survive rescheduling. Set `KICKOFF_FIXTURES_SOURCE=demo` to opt into the synthetic schedule.
- **Results.** OpenFootball fixtures use published scores from the selected and preceding season together with 5,320 bundled results from 2022–23 through 2024–25. The UI shows the latest available published result date and the latest league result used for each forecast. The historical backtest uses the bundled archive. The data format is `[league, date, home, away, homeGoals, awayGoals, halfTimeScore]`. The club names in the archive are mapped in `src/data/teams.json`. [OpenFootball public-domain results](https://github.com/openfootball/football.json)
- **Expected goals.** The model estimates scoring rates from league averages, venue-specific scoring and conceding, the last five and ten matches, and a limited head-to-head adjustment. These expected totals come from final scores and are distinct from shot-level xG. The model uses league priors to smooth small samples. When the current window lacks league records, the demo can use older archived matches.
- **Markets.** The independent Poisson score distribution supplies 1X2, double chance, draw no bet, total goals from 0.5 to 4.5, both teams to score, team totals, exact scores from 0–0 to 5–5, clean sheets and whole/half-goal Asian handicaps. A separate half-time scoring share supplies first- and second-half goal totals and first-half results when half-time data is sufficient. Refund probabilities are shown separately from win probabilities. Markets overlap, so probabilities across the ranked list do not sum to 100%.
- **Validation.** History shows a walk-forward replay of 2024–25 match-result forecasts from five leagues, alongside actual scores. Every forecast uses earlier dates only. Accuracy is the hit rate of the top 1X2 prediction. The multiclass Brier score sums squared errors across all three outcomes and averages that sum across fixtures. Calibration compares top 1X2 forecast ranges with observed hit rates. Its error is the sample-weighted average gap across occupied ranges. The backtest is an offline retrospective and does not establish live accuracy or betting performance.
- **Data coverage.** Missing samples suppress the affected predictions. Corners, cards, quarter-handicaps and model adjustments for injuries are outside this release. The fixture details can show supplied injury reports. Future cards and corners markets need their own historical event data, count models and backtests.

Club crests identify real clubs and remain the property of their respective owners. The banner was generated for Kickoff. The font license is in `public/fonts/OFL-Manrope.txt`. [Crest source](https://github.com/luukhopman/football-logos) · [Flag source](https://github.com/lipis/flag-icons) · [Manrope](https://github.com/google/fonts/tree/main/ofl/manrope)

## Optional Supabase schedule

1. Apply [schema.sql](supabase/schema.sql) in the project's SQL editor. It grants public reads of fixture rows and leaves writes to trusted administrative or ingestion processes.
2. Copy `.env.example` to `.env.local`. Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` to the project URL and publishable or legacy anon key. Restart the app.
3. Insert rows into `public.kickoff_fixtures` using the league and team identifiers from `src/data/leagues.json` and `src/data/teams.json`. Set `kickoff` as an ISO timestamp with a time zone. Optionally set `injuries` to sourced team-news strings. A connected database with no matching rows displays an empty schedule.

The server-only fixture loader validates rows with Zod and labels its source. It uses the published OpenFootball schedule with a notice when configuration or fetching fails. The optional Supabase adapter loads fixtures only. Historical match features and history reporting continue to use the bundled archive. Keep service-role credentials out of the application.

The provider boundary is `src/lib/provider.ts`, with fixture and result contracts in `src/lib/types.ts`. The calculation layer is `src/lib/model.ts`, and the retrospective evaluation is in `src/lib/football.ts`. A future adapter can normalize authorized [API-Football](https://www.api-football.com/) and [football-data.org](https://www.football-data.org/) feeds into those contracts or import historical data from [Football-Data.co.uk](https://www.football-data.co.uk/) subject to its terms. Python and FastAPI can serve future statistical models behind the same contracts if the TypeScript engine outgrows the MVP.

## Integration references

Kickoff uses an original interface and a TypeScript model. The following repositories were reviewed as design or integration references. Their code is not bundled.

| Repository | Relevant role |
| --- | --- |
| [OpenUI](https://github.com/wandb/openui) | UI iteration and component prototyping |
| [Crawl4AI](https://github.com/unclecode/crawl4ai) | Supplementary extraction from sources that permit it |
| [Apache Airflow](https://github.com/apache/airflow) | Scheduled imports and reproducible retraining jobs |
| [LocalAI](https://github.com/mudler/LocalAI) | Local explanation of already-computed model output |
| [PraisonAI](https://github.com/MervinPraison/PraisonAI) | Orchestration for future specialized analysis |
| [Activepieces](https://github.com/activepieces/activepieces) | Future workflow automation and notifications |
| [AI Hedge Fund](https://github.com/virattt/ai-hedge-fund) | Reference for independent analytical signals |
| [AionUi](https://github.com/iOfficeAI/AionUi) | Assistant and multi-agent interface reference |
| [OpenHands](https://github.com/OpenHands/OpenHands) | Optional development and testing tooling |
