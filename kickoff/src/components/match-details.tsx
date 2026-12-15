"use client";

import { useState } from "react";
import { format, parseISO } from "date-fns";
import { ArrowLeft, CalendarDays, ChartNoAxesCombined, Clock3, HeartPulse, Target, Users } from "lucide-react";
import Link from "next/link";
import { kickoffTime, percent } from "@/lib/dates";
import type { Match } from "@/lib/football";
import type { Team, TeamStats } from "@/lib/types";
import { Crest, FavouriteButton, Meter, PredictionList, Probability } from "./match-card";

function Form({ team, stats, venue }: { team: Team; stats: TeamStats; venue: string }) {
  return <div className="team-stat">
    <h3><Crest team={team} size={25} />{team.name}</h3>
    <p className="muted">Last five · newest first</p>
    <div className="form-badges">{stats.form.map((result, index) =>
      <span className={`form-${result.toLowerCase()}`} key={index} title={{ W: "Win", D: "Draw", L: "Loss" }[result]}>{result}</span>,
    )}</div>
    <dl className="metric-list">
      <div><dt>{venue} matches in sample</dt><dd>{stats.played}</dd></div>
      <div><dt>{venue} goals scored / match</dt><dd>{stats.played ? stats.goalsFor.toFixed(2) : "—"}</dd></div>
      <div><dt>{venue} goals conceded / match</dt><dd>{stats.played ? stats.goalsAgainst.toFixed(2) : "—"}</dd></div>
      <div><dt>Last 5 scored / conceded*</dt><dd>{stats.lastFive.map(value => value.toFixed(2)).join(" / ")}</dd></div>
      <div><dt>Last 10 scored / conceded*</dt><dd>{stats.lastTen.map(value => value.toFixed(2)).join(" / ")}</dd></div>
    </dl>
  </div>;
}

export function MatchDetails({ match }: { match: Match }) {
  const { home, away, analysis } = match;
  const [market, setMarket] = useState("");
  const top = analysis?.predictions[0];
  const options = analysis ? Array.from(new Set(analysis.predictions.map(item => item.market))) : [];
  const alternatives = (analysis?.predictions ?? []).filter(item => market ? item.market === market : item.id !== top?.id);

  const teamName = (sourceName: string) => [home, away].find(team => team.sourceName === sourceName)?.name ?? sourceName;
  return <>
    <Link className="text-link back-link" href="/matches"><ArrowLeft size={16} /> Back to matches</Link>
    <section className="detail-hero">
      <div className="detail-meta"><img src={match.league.flag} className="country-flag" alt="" width={22} height={22} /> {match.league.name} <span>·</span> {match.league.country}</div>
      <h1><span><Crest team={home} size={65} /> {home.name}</span><small>vs</small><span><Crest team={away} size={65} /> {away.name}</span></h1>
      <div className="detail-meta">
        <span><CalendarDays size={15} /> {format(parseISO(match.date), "EEE, MMM d, yyyy")}</span>
        <span><Clock3 size={15} /> {match.kickoff ? kickoffTime(match.kickoff) + " UTC" : "Time TBC"}</span>
        <span className="data-badge"><i />{match.source === "demo" ? "Demo fixture" : match.source === "openfootball" ? "OpenFootball fixture" : "Supabase fixture"}</span>
      </div>
      {match.status && <p>{match.status}</p>}
      {match.timingSource === "provisional" && <p className="muted">Provisional match date. A kickoff time has yet to be corroborated.</p>}
      {match.timingSource === "fpl-archive" && <p className="muted">
        Kickoff source <a className="text-link" href="https://github.com/vaastav/Fantasy-Premier-League">Fantasy Premier League archive</a>
      </p>}
      {match.resultUnavailable && <p className="muted">No result published in the current feed.</p>}
      {match.score && <p><strong>Full time · {match.score.join("–")}</strong></p>}
      <FavouriteButton match={match} />
    </section>
    <div className="detail-layout">
      <section className="content-panel">
        <h2><Target size={21} /> Predictions</h2>
        {top ? <>
          <div className="best-prediction detail-best">
            <span className="best-label"><Target size={14} /> {match.score || match.resultUnavailable ? "Pre-match estimate" : "Most likely outcome"}</span>
            <div className="best-main"><strong>{top.label}</strong><Probability value={top.probability} /></div>
            <Meter value={top.probability} />
            <p>{top.explanation}{top.push !== undefined && ` Refund probability: ${percent(top.push)}%.`}</p>
          </div>
          <div className="detail-prediction-heading"><h3>{market ? "Market predictions" : "Alternative predictions"}</h3>
            <select aria-label="Betting market" value={market} onChange={e => setMarket(e.target.value)}>
              <option value="">All markets</option>
              {options.map(option => <option key={option}>{option}</option>)}
            </select>
          </div>
          <PredictionList predictions={alternatives} />
        </> : <p className="muted">Insufficient historical data for a prediction.</p>}
      </section>
      <div className="detail-side">
        {analysis && <>
          <section className="content-panel">
            <h2><ChartNoAxesCombined size={20} /> Team form</h2>
            <div className="xg"><span><strong>{analysis.expected[0].toFixed(2)}</strong> {home.name}</span><small>Projected goals</small><span><strong>{analysis.expected[1].toFixed(2)}</strong> {away.name}</span></div>
            <Form team={home} stats={analysis.home} venue="Home" />
            <Form team={away} stats={analysis.away} venue="Away" />
            <p className="muted archive-note">*Recent averages are smoothed using league rates. Model sample contains {analysis.sampleSize} league matches. {match.resultsThrough && `Most recent league result used: ${format(parseISO(match.resultsThrough), "MMM d, yyyy")}.`}</p>
          </section>
          <section className="content-panel">
            <h2><Users size={20} /> Head to head</h2>
            {analysis.headToHead.length ? <ul className="head-to-head">{analysis.headToHead.map(row => <li key={row.date + row.home}>
              <small>{format(parseISO(row.date), "MMM d, yyyy")}</small>
              <span>{teamName(row.home)} <strong>{row.score.join("–")}</strong> {teamName(row.away)}</span>
            </li>)}</ul> : <p className="muted">No meetings in the model sample.</p>}
          </section>
        </>}
        <section className="content-panel">
          <h2><HeartPulse size={20} /> Injuries and suspensions</h2>
          {match.injuries?.length ? <><ul className="injury-list">{match.injuries.map((injury, index) => <li key={index}>{injury}</li>)}</ul>
          <p className="muted">Reported team news is displayed here and is excluded from the goal-rate calculation.</p></> :
            <p className="muted">No verified team news is available for this fixture.</p>}
        </section>
      </div>
    </div>
  </>;
}
