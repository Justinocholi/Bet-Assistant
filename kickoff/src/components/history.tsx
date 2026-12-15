"use client";

import { useState } from "react";
import { format, parseISO } from "date-fns";
import { Activity, Check, History, Target, X } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import leagues from "@/data/leagues.json";
import { percent } from "@/lib/dates";
import type { backtest } from "@/lib/football";

export function HistoryDashboard({ data }: { data: ReturnType<typeof backtest> }) {
  const [limit, setLimit] = useState(15);
  const accuracy = data.count ? percent(data.correct / data.count) : 0;
  return <>
    <div className="subpage-heading">
      <span className="heading-icon"><History size={23} /></span>
      <h1>Prediction History</h1>
      <p>Compare historical match-result forecasts with the actual scores.</p>
      <span className="data-badge"><i />2024–25 backtest</span>
    </div>
    <div className="history-metrics">
      <section className="content-panel"><Activity size={19} /><span>Matches evaluated</span><strong>{data.count.toLocaleString("en-US")}</strong></section>
      <section className="content-panel"><Target size={19} /><span>Top 1X2 accuracy</span><strong>{accuracy}%</strong></section>
      <section className="content-panel"><History size={19} /><span>Multiclass Brier score</span><strong>{data.brier.toFixed(3)}</strong></section>
      <section className="content-panel"><Activity size={19} /><span>Calibration error</span><strong>{(data.calibrationError * 100).toFixed(1)} pp</strong></section>
    </div>
    <section className="content-panel chart-panel">
      <h2>Probability calibration</h2>
      <p className="muted">Average predicted probability and observed hit rate for the highest-probability 1X2 pick, grouped by forecast range.</p>
      <div className="chart-area" role="img" aria-label="Bar chart of average predicted probabilities and observed hit rates">
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 800, height: 270 }}>
          <BarChart data={data.calibration} margin={{ left: -18, right: 14, top: 10, bottom: 0 }}>
            <CartesianGrid stroke="#293039" vertical={false} />
            <XAxis dataKey="band" tick={{ fill: "#a8b1bb", fontSize: 11 }} tickLine={false} axisLine={false} interval={0} />
            <YAxis domain={[0, 100]} tickFormatter={n => `${n}%`} tick={{ fill: "#a8b1bb", fontSize: 11 }} tickLine={false} axisLine={false} />
            <Tooltip cursor={{ fill: "#202833" }} contentStyle={{ background: "#131920", border: "1px solid #293039", borderRadius: 8 }}
              itemStyle={{ color: "#e5e8ed" }} formatter={n => `${n}%`} labelFormatter={(label, payload) => `${label} · ${payload[0]?.payload.n ?? 0} matches`} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="forecast" name="Predicted" fill="#35e6a1" radius={[4, 4, 0, 0]} maxBarSize={39} />
            <Bar dataKey="observed" name="Observed" fill="#7b8ee5" radius={[4, 4, 0, 0]} maxBarSize={39} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="calibration-data"><summary>View calibration data</summary>
        <table><thead><tr><th>Range</th><th>Predicted</th><th>Observed</th><th>Matches</th></tr></thead>
          <tbody>{data.calibration.map(row => <tr key={row.band}><td>{row.band}</td><td>{row.forecast}%</td><td>{row.observed}%</td><td>{row.n}</td></tr>)}</tbody>
        </table>
      </details>
      <p className="muted archive-note">Each match was evaluated using results from earlier dates. The backtest uses OpenFootball results across five leagues and measures 1X2 outcomes only. Lower Brier scores indicate more accurate probabilities.</p>
    </section>
    <section className="content-panel history-panel">
      <h2>Recent backtested matches</h2>
      <div className="table-scroll"><table>
        <thead><tr><th>Date</th><th>Match</th><th>Prediction</th><th>Actual</th><th>Result</th></tr></thead>
        <tbody>{data.rows.slice(0, limit).map(row => <tr key={row.key}>
          <td>{format(parseISO(row.date), "MMM d, yyyy")}</td>
          <td><strong>{row.home} vs {row.away}</strong><small>{leagues.find(league => league.id === row.league)?.name}</small></td>
          <td>{row.predicted} <small>{percent(row.probability)}% probability</small></td>
          <td>{row.score.join("–")} <small>{row.actual}</small></td>
          <td>{row.hit ? <span className="outcome hit"><Check size={14} /> Hit</span> : <span className="outcome miss"><X size={14} /> Miss</span>}</td>
        </tr>)}</tbody>
      </table></div>
      {limit < data.rows.length && <button className="button secondary load-more" onClick={() => setLimit(limit + 15)}>Show more matches</button>}
    </section>
  </>;
}
