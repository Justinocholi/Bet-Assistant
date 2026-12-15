"use client";

import { ArrowUpRight, ChevronDown, ChevronRight, Clock3, Shield, Star, Target } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { kickoffTime, percent } from "@/lib/dates";
import type { Match } from "@/lib/football";
import { useFavourites } from "@/lib/store";
import type { Prediction, Team } from "@/lib/types";

export function Crest({ team, size = 28 }: { team: Team; size?: number }) {
  return team.crest
    ? <img className="crest" src={team.crest} alt="" width={size} height={size} />
    : <Shield className="crest placeholder-crest" size={size} aria-hidden />;
}

export function FavouriteButton({ match }: { match: Match }) {
  const saved = useFavourites(state => state.ids.includes(match.id));
  const toggle = useFavourites(state => state.toggle);
  const label = saved ? "Remove from favourites" : "Add to favourites";
  return <button type="button" title={label} aria-label={label + `: ${match.home.name} vs ${match.away.name}`}
    aria-pressed={saved} className={`icon-btn favourite ${saved ? "saved" : ""}`} onClick={() => toggle(match.id)}>
    <Star size={17} fill={saved ? "currentColor" : "none"} aria-hidden />
  </button>;
}

export function Probability({ value }: { value: number }) {
  return <span className={`prob-value ${value >= .75 ? "very-likely" : value >= .5 ? "likely" : "less-likely"}`}>{percent(value)}<span>%</span></span>;
}

export function Meter({ value }: { value: number }) {
  return <div className="meter" role="meter" aria-label="Model probability" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent(value)}>
    <span className={value >= .75 ? "very-likely" : value >= .5 ? "likely" : "less-likely"} style={{ width: `${value * 100}%` }} />
  </div>;
}

export function PredictionList({ predictions }: { predictions: Prediction[] }) {
  return <div className="prediction-list">
    {predictions.map(item => <details className="prediction-row" key={item.id}>
      <summary><span><strong>{item.label}</strong><small>{item.market}</small></span>
        <Probability value={item.probability} /><ChevronDown size={15} aria-hidden /></summary>
      <p>{item.explanation}{item.push !== undefined && ` Refund probability: ${percent(item.push)}%.`}</p>
    </details>)}
  </div>;
}

export function MatchCard({ match, predictions, ranked = false }: { match: Match; predictions: Prediction[]; ranked?: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const [best, ...alternatives] = predictions;
  const url = `/matches/${match.id}`;
  return <article className="match-card">
    <div className="match-content">
      <div className="match-teams">
        <div className="match-meta"><Clock3 size={13} aria-hidden /> <time dateTime={match.kickoff ?? match.date}>{ranked && new Date(match.date + "T00:00:00Z").toUTCString().slice(5, 11) + " · "}{match.kickoff ? kickoffTime(match.kickoff) : "Time TBC"}</time>
          {ranked && <span title={match.league.country}>{match.league.name}</span>}
          {match.status && <span>{match.status}</span>}
          {match.timingSource === "provisional" && <span>Provisional date</span>}
          {match.resultUnavailable && <span>Result unavailable</span>}
          {match.score && <strong>FT {match.score.join("–")}</strong>}
        </div>
        <Link href={url} className="teams-link" aria-label={`Match details: ${match.home.name} vs ${match.away.name}`}>
          {[match.home, match.away].map(team => <span className="team-line" key={team.id}><Crest team={team} size={25} />{team.name}</span>)}
        </Link>
      </div>
      {best
        ? <div className="best-prediction">
            <span className="best-label"><Target size={13} aria-hidden /> {match.score || match.resultUnavailable ? "Pre-match estimate" : "Most likely outcome"}</span>
            <div className="best-main"><strong>{best.label}</strong><Probability value={best.probability} /></div>
            <Meter value={best.probability} />
          </div>
        : <div className="best-prediction unavailable"><Target size={16} /> {match.status ? "Prediction unavailable" : "Insufficient historical data"}</div>}
      <FavouriteButton match={match} />
    </div>
    <div className="match-footer">
      <Link href={url} className="text-link muted-link">Match details <ArrowUpRight size={13} aria-hidden /></Link>
      {best && <button className="text-link" type="button" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>
        {expanded ? "Hide predictions" : "View all predictions"} <ChevronDown className={expanded ? "rotate-180" : ""} size={15} aria-hidden />
      </button>}
    </div>
    {expanded && best && <div className="match-expanded">
      <p className="best-explanation">{best.explanation}{best.push !== undefined && ` Refund probability: ${percent(best.push)}%.`}</p>
      {alternatives.length ? <PredictionList predictions={alternatives} /> : <p className="muted">No other predictions match these filters.</p>}
    </div>}
  </article>;
}

export function MatchShortcut({ match, prediction }: { match: Match; prediction: Prediction }) {
  return <Link href={`/matches/${match.id}`} className="shortcut">
    <div className="shortcut-crests"><Crest team={match.home} size={21} /><Crest team={match.away} size={21} /></div>
    <div className="shortcut-copy"><strong>{match.home.name} vs {match.away.name}</strong><span>{prediction.label}</span></div>
    <Probability value={prediction.probability} /><ChevronRight size={14} aria-hidden />
  </Link>;
}
