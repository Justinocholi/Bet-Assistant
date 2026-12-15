"use client";

import { format, parseISO } from "date-fns";
import {
  Activity, ArrowDown, ArrowRight, CalendarDays, ChartNoAxesCombined, ChevronLeft,
  ChevronRight, CircleHelp, Clock3, ListFilter, Search, Star, Target, TrendingUp, Trophy, X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import leagueData from "@/data/leagues.json";
import { offsetDate } from "@/lib/dates";
import type { Match } from "@/lib/football";
import { markets } from "@/lib/model";
import type { FixtureSource } from "@/lib/types";
import { useFavourites } from "@/lib/store";
import { MatchCard, MatchShortcut } from "./match-card";

export type View = "home" | "matches" | "top" | "favourites";
type DashboardProps = {
  matches: Match[];
  today: string;
  date: string;
  view: View;
  provider: FixtureSource;
  asOf: number;
  notice?: string;
  resultsThrough?: string;
};

const sourceLabels: Record<FixtureSource, string> = {
  demo: "Demo data", supabase: "Supabase fixtures", openfootball: "OpenFootball fixtures",
};

const pageInfo = {
  matches: { title: "Matches", subtitle: "Browse fixtures and explore calculated outcomes.", icon: CalendarDays },
  top: { title: "Top Predictions", subtitle: "The highest-probability outcome for each upcoming fixture, ranked.", icon: Trophy },
  favourites: { title: "Favourites", subtitle: "Keep the fixtures you’re following in one place.", icon: Star },
};

function DateStrip({ selected, today, onSelect }: { selected: string; today: string; onSelect: (date: string) => void }) {
  const [anchor, setAnchor] = useState(selected);
  const picker = useRef<HTMLInputElement>(null);
  const visibleAnchor = selected < offsetDate(anchor, -2) || selected > offsetDate(anchor, 4) ? selected : anchor;
  const days = Array.from({ length: 7 }, (_, index) => offsetDate(visibleAnchor, index - 2));
  const jump = (days: number) => {
    const date = offsetDate(selected, days);
    onSelect(date);
    if (date < offsetDate(anchor, -2) || date > offsetDate(anchor, 4)) setAnchor(date);
  };

  return <div className="date-strip" aria-label="Fixture dates">
    <button type="button" className="icon-btn date-arrow" aria-label="Previous date" onClick={() => jump(-1)}><ChevronLeft size={16} /></button>
    <div className="date-items">
      {days.map(day => <button key={day} className={`date-item ${day === selected ? "selected" : ""}`} type="button"
        aria-label={format(parseISO(day), "EEEE, MMMM d")} aria-pressed={day === selected} onClick={() => onSelect(day)}>
        <span>{day === today ? "Today" : format(parseISO(day), "EEE")}</span>
        <strong className="date-full">{format(parseISO(day), "MMM d")}</strong>
        <strong className="date-compact">{format(parseISO(day), "d")}</strong>
      </button>)}
    </div>
    <button type="button" className="icon-btn date-arrow" aria-label="Next date" onClick={() => jump(1)}><ChevronRight size={16} /></button>
    <label className="icon-btn calendar-picker" title="Choose a date">
      <CalendarDays size={17} aria-hidden />
      <input ref={picker} type="date" aria-label="Choose a date" value={selected}
        onClick={() => { try { picker.current?.showPicker?.(); } catch { /* The input remains keyboard-accessible. */ } }}
        onChange={event => {
          if (!event.target.value) return;
          onSelect(event.target.value);
          setAnchor(event.target.value);
        }} />
    </label>
  </div>;
}

function Hero({ provider }: { provider: FixtureSource }) {
  return <section className="hero" aria-labelledby="hero-title">
    <div className="hero-copy">
      <span className="eyebrow hero-chip"><Activity size={14} aria-hidden /> Match intelligence</span>
      <h1 id="hero-title">The game, <span>decoded.</span></h1>
      <p>See the most likely outcome for every fixture, with match predictions backed by football data.</p>
      <div className="hero-actions">
        <a href="#fixtures" className="button primary">Explore matches <ArrowDown size={16} aria-hidden /></a>
        <Link href="/top-predictions" className="hero-link">Top predictions <ArrowRight size={15} aria-hidden /></Link>
      </div>
    </div>
    <span className="data-badge"><i />{sourceLabels[provider]}</span>
  </section>;
}

function SidePanel({ matches }: { matches: Match[] }) {
  const top = matches.flatMap(match => {
    const prediction = match.analysis?.predictions[0];
    return prediction ? [{ match, prediction }] : [];
  }).sort((a, b) => b.prediction.probability - a.prediction.probability).slice(0, 3);

  return <aside className="dashboard-side">
    <section className="side-panel">
      <div className="side-title"><span className="side-icon"><TrendingUp size={18} /></span>
        <div><h2>Top Predictions</h2><p>Highest probabilities for this date</p></div>
      </div>
      {top.length ? <div className="shortcuts">{top.map(({ match, prediction }) =>
        <MatchShortcut key={match.id} match={match} prediction={prediction} />,
      )}</div> : <p className="panel-empty muted">No upcoming predictions for this date.</p>}
      <Link className="side-action" href="/top-predictions">View all top predictions <ArrowRight size={15} /></Link>
    </section>
    <section className="side-panel model-panel">
      <div className="side-title"><span className="side-icon"><ChartNoAxesCombined size={18} /></span>
        <div><h2>How predictions work</h2><p>Inside the model</p></div>
      </div>
      <p>A Poisson model combines scoring history, recent form and home advantage to estimate the chance of each outcome.</p>
      <Link className="side-action" href="/history">Explore model accuracy <ArrowRight size={15} /></Link>
    </section>
  </aside>;
}

function isUpcoming(match: Match, today: string, asOf: number) {
  if (match.status || match.score) return false;
  if (match.source === "demo") return match.date >= today;
  return match.kickoff ? Date.parse(match.kickoff) >= asOf : match.date > today;
}

export function Dashboard({ matches, today, date: selected, view, provider, asOf, notice, resultsThrough }: DashboardProps) {
  const path = usePathname();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const selectDate = (date: string) => {
    if (date !== selected) startTransition(() => router.replace(`${path}?date=${date}`, { scroll: false }));
  };
  const [league, setLeague] = useState("");
  const [market, setMarket] = useState("");
  const [minimum, setMinimum] = useState(0);
  const [search, setSearch] = useState("");
  const favourites = useFavourites(state => state.ids);
  const missingFavourites = useMemo(() => view === "favourites"
    ? favourites.filter(id => !matches.some(match => match.id === id))
    : [], [favourites, matches, view]);
  const [additionalFavourites, setAdditionalFavourites] = useState<Match[]>([]);
  const [favouriteError, setFavouriteError] = useState(false);
  const [loadedIds, setLoadedIds] = useState<string[]>([]);
  const loadingFavourites = missingFavourites.length > 0 && loadedIds !== missingFavourites;
  useEffect(() => {
    if (!missingFavourites.length) return;
    const controller = new AbortController();
    const batches = Array.from({ length: Math.ceil(missingFavourites.length / 25) }, (_, index) =>
      missingFavourites.slice(index * 25, index * 25 + 25),
    );
    void Promise.all(batches.map(async ids => {
      const params = new URLSearchParams(ids.map(id => ["id", id]));
      const response = await fetch(`/api/fixtures?${params}`, { signal: controller.signal });
      if (!response.ok) throw new Error("Saved fixtures unavailable");
      return await response.json() as Match[];
    })).then(data => {
      if (controller.signal.aborted) return;
      setAdditionalFavourites(data.flat());
      setFavouriteError(false);
      setLoadedIds(missingFavourites);
    }, () => {
      if (controller.signal.aborted) return;
      setFavouriteError(true);
      setLoadedIds(missingFavourites);
    });
    return () => controller.abort();
  }, [missingFavourites]);
  const hasDates = view === "home" || view === "matches";
  const matchesForView = useMemo(() => (
    view === "favourites" ? [...matches, ...additionalFavourites.filter(match => !matches.some(row => row.id === match.id))] : matches
  ).filter(match =>
    hasDates ? match.date === selected
      : view === "top" ? isUpcoming(match, today, asOf)
        : favourites.includes(match.id),
  ), [matches, additionalFavourites, hasDates, selected, view, favourites, today, asOf]);
  const text = search.trim().toLowerCase();
  const filtered = matchesForView.filter(match =>
    (!league || match.league.id === league) &&
    [match.home.name, match.away.name, match.league.name, match.league.country].join(" ").toLowerCase().includes(text),
  ).map(match => ({
    match,
    predictions: (match.analysis?.predictions ?? []).filter(item => (!market || item.market === market) && item.probability >= minimum / 100),
  })).filter(item => !(market || minimum || view === "top") || item.predictions.length);
  if (view === "top") filtered.sort((a, b) => b.predictions[0].probability - a.predictions[0].probability);
  const active = Boolean(league || market || minimum || text);
  const nextFixtureDate = hasDates ? matches.map(match => match.date).filter(day => day > selected).sort()[0] : undefined;
  const clear = () => { setLeague(""); setMarket(""); setMinimum(0); setSearch(""); };
  const info = view === "home" ? null : pageInfo[view];
  const Icon = info?.icon;

  return <>
    {view === "home" ? <Hero provider={provider} /> : <div className="subpage-heading">
      {Icon && <span className="heading-icon"><Icon size={23} /></span>}
      <h1>{info?.title}</h1><p>{info?.subtitle}</p>
      <span className="data-badge"><i />{sourceLabels[provider]}</span>
    </div>}
    {notice && <p role="status" className="notice">{notice}</p>}
    <div className={view === "home" ? "dashboard-layout" : "dashboard-layout single-column"}>
      <section id="fixtures" className="fixture-section" aria-label="Football fixtures" aria-busy={pending || loadingFavourites}>
        {view === "home" && <div className="section-title">
          <div><h2>Match Centre</h2><p>Fixtures and model predictions</p></div>
          <span className="utc"><Clock3 size={14} /> All times UTC</span>
        </div>}
        {hasDates && <DateStrip selected={selected} today={today} onSelect={selectDate} />}
        <div className="filters" aria-label="Fixture filters">
          <div className="filter-search"><Search size={16} aria-hidden />
            <input aria-label="Search teams or leagues" placeholder="Search teams or leagues…" value={search} onChange={event => setSearch(event.target.value)} />
            {search && <button className="clear-search" aria-label="Clear search" onClick={() => setSearch("")}><X size={14} /></button>}
          </div>
          <label className="select-filter"><Trophy size={15} aria-hidden /><select aria-label="League" value={league} onChange={e => setLeague(e.target.value)}>
            <option value="">All leagues</option>{leagueData.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}
          </select></label>
          <label className="select-filter"><ListFilter size={16} aria-hidden /><select aria-label="Betting market" value={market} onChange={e => setMarket(e.target.value)}>
            <option value="">All markets</option>{markets.map(item => <option key={item}>{item}</option>)}
          </select></label>
          <label className="select-filter"><Target size={15} aria-hidden /><select aria-label="Minimum probability" value={minimum} onChange={e => setMinimum(+e.target.value)}>
            <option value={0}>Any probability</option>{[25, 50, 60, 70, 75, 80, 85, 90, 95, 99].map(n => <option key={n} value={n}>{n}% or higher</option>)}
          </select></label>
        </div>
        {provider === "openfootball" && <p className="muted archive-note">
          OpenFootball schedule. Premier League kickoff times use the <a className="text-link" href="https://github.com/vaastav/Fantasy-Premier-League">Fantasy Premier League archive</a> where available. Uncorroborated dates are provisional. {resultsThrough && `Latest results in this feed: ${format(parseISO(resultsThrough), "MMM d, yyyy")}.`}
        </p>}
        <div className="result-meta" aria-live="polite">
          <span>{pending ? "Loading fixtures…" : `${hasDates ? format(parseISO(selected), "EEEE, MMMM d") + " · " : ""}${filtered.length} ${filtered.length === 1 ? "match" : "matches"}${!hasDates ? " · All times UTC" : ""}`}</span>
          {active && <button className="text-link" onClick={clear}>Clear filters <X size={13} /></button>}
        </div>
        {loadingFavourites && <p role="status" className="muted">Loading saved fixtures…</p>}
        {view === "favourites" && favouriteError && !loadingFavourites && <p role="status" className="notice">Some saved fixtures could not be loaded.</p>}
        {!filtered.length && !loadingFavourites && <div className="empty-state">
          {view === "favourites" && !active ? <Star size={25} /> : <CircleHelp size={25} />}
          <h3>{active ? "No matching fixtures" : view === "favourites" ? "No favourites yet" : "No fixtures available"}</h3>
          <p>{active ? "Try a different search or reset your filters." : view === "favourites" ? "Select the star on a match to save it here." : "Try another date to see more fixtures."}</p>
          {active ? <button className="button secondary" onClick={clear}>Reset filters</button>
            : view === "favourites" ? <Link className="button secondary" href="/matches">Browse matches</Link>
              : nextFixtureDate && <button className="button secondary" onClick={() => selectDate(nextFixtureDate)}>
                Next matchday · {format(parseISO(nextFixtureDate), "MMM d")}
              </button>}
        </div>}
        {view === "top"
          ? <div className="match-stack">{filtered.map(({ match, predictions }) => <MatchCard key={match.id + market} match={match} predictions={predictions} ranked />)}</div>
          : leagueData.map(group => {
            const entries = filtered.filter(item => item.match.league.id === group.id);
            return entries.length > 0 && <section className="league-group" key={group.id}>
              <div className="league-heading"><img src={group.flag} className="country-flag" alt="" width={25} height={25} />
                <h3>{group.name}</h3><span>{group.country}</span><span className="league-count">{entries.length}</span>
              </div>
              <div className="match-stack">{entries.map(({ match, predictions }) =>
                <MatchCard key={match.id + market} match={match} predictions={predictions} ranked={view === "favourites"} />,
              )}</div>
            </section>;
          })}
      </section>
      {view === "home" && <SidePanel matches={matches.filter(match => match.date === selected && isUpcoming(match, today, asOf))} />}
    </div>
  </>;
}
