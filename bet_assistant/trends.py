"""Screener & trends: hit-rate form analysis for every selection on the board.

This powers the screener view of the web app — a Linemate-style research surface
built on our own engine and design. For each fixture on the slate it reports,
per selection:

* bookmaker odds, model probability, vig-free market probability, edge and EV
  (the same value math the pipeline uses — one source of truth via assess_value);
* each side's recent form as a W/D/L sequence built from real (or synthetic)
  match history — never fabricated: teams without history simply show none;
* hit rates over the last 5 / 10 matches for the selection, and current streak.

Honesty rules carry over: numbers are estimates, "no bet" rows stay on the
board (research is not a recommendation), and NaN never leaks into JSON — an
unassessable number is null with a reason.
"""

from __future__ import annotations

import math
from datetime import date

from .bankroll import responsible_gambling_notice
from .config import Config, ModelGate
from .data.providers import MockProvider, safe_get_fixtures
from .data.schema import Sport
from .demo import _build_mock_predictor, _DISCLAIMER
from .models.base import InsufficientModelData
from .odds.value import assess_value

_SUPPORTED = ("football", "basketball", "tennis")

# History window used to build form sequences for the synthetic slate.
_HISTORY_START = date(2025, 1, 1)
_HISTORY_END = date(2025, 3, 1)
_SLATE_DATE = date(2025, 3, 2)


def _team_sequences(results) -> dict[str, list[str]]:
    """Chronological W/D/L sequence per team/player from settled results."""
    seq: dict[str, list[str]] = {}
    for res in results:
        market = res.match.odds[0].market if res.match.odds else None
        winner = res.outcomes.get(market)
        if winner is None:
            continue
        home, away = res.match.home, res.match.away
        if winner == "home":
            h, a = "W", "L"
        elif winner == "away":
            h, a = "L", "W"
        else:  # draw
            h = a = "D"
        seq.setdefault(home, []).append(h)
        seq.setdefault(away, []).append(a)
    return seq


def _rate(seq: list[str], outcome: str, last: int) -> float | None:
    window = seq[-last:]
    if not window:
        return None
    return sum(1 for r in window if r == outcome) / len(window)


def _streak(seq: list[str]) -> str | None:
    """Current run, e.g. 'W4' or 'L2'. None with no history."""
    if not seq:
        return None
    last = seq[-1]
    n = 0
    for r in reversed(seq):
        if r != last:
            break
        n += 1
    return f"{last}{n}"


def _selection_hit_rates(
    selection: str, home_seq: list[str], away_seq: list[str], last: int
) -> float | None:
    """How often this selection would have hit over each side's last N.

    home -> home side's win rate; away -> away side's win rate;
    draw -> mean of both sides' draw rates (needs history on both).
    """
    if selection == "home":
        return _rate(home_seq, "W", last)
    if selection == "away":
        return _rate(away_seq, "W", last)
    if selection == "draw":
        h, a = _rate(home_seq, "D", last), _rate(away_seq, "D", last)
        if h is None or a is None:
            return None
        return (h + a) / 2
    return None


def _clean(x):
    """NaN/inf are invalid in strict JSON; report unassessable as null."""
    if isinstance(x, float) and not math.isfinite(x):
        return None
    return x


def run_screener(sport_name: str) -> dict:
    """Build the screener payload for one sport (synthetic slate).

    Returns every selection on the slate with value math + form context. Rows
    are research data, not recommendations; ``is_value`` marks the ones that
    clear the configured edge threshold.
    """
    name = (sport_name or "basketball").lower()
    if name not in _SUPPORTED:
        raise ValueError(
            f"unsupported sport {name!r}; choose one of {', '.join(_SUPPORTED)}"
        )
    sport = Sport(name)

    provider = MockProvider(seed=42, fail_rate=0.0, thin_rate=0.25)
    market, model_key, predictor = _build_mock_predictor(sport, provider)
    config = Config(models=ModelGate(**{model_key: True}))

    history = provider.get_results(sport, _HISTORY_START, _HISTORY_END)
    sequences = _team_sequences(history)

    payload: dict = {
        "sport": name,
        "date": _SLATE_DATE.isoformat(),
        "market": market,
        "source": "synthetic",
        "notice": responsible_gambling_notice(),
        "disclaimer": _DISCLAIMER,
        "rows": [],
        "error": None,
    }

    fixtures, error = safe_get_fixtures(provider, sport, _SLATE_DATE)
    if error:
        payload["error"] = error
        return payload

    for match in fixtures:
        line = match.odds_for(market)
        if line is None:
            continue
        home_seq = sequences.get(match.home, [])
        away_seq = sequences.get(match.away, [])

        try:
            output = predictor(match)
            model_probs = output.probabilities
            samples = output.effective_samples
            band = output.confidence_half_width
        except InsufficientModelData:
            model_probs, samples, band = {}, 0, None

        assessments = assess_value(
            market=market,
            decimal_odds=line.selections,
            model_probs=model_probs,
            config=config.value,
            effective_samples=samples,
            missing_fields=match.quality.missing_fields,
        ) if model_probs else []

        by_sel = {a.selection: a for a in assessments}
        for sel, odds in line.selections.items():
            a = by_sel.get(sel)
            row = {
                "match": f"{match.home} vs {match.away}",
                "home": match.home,
                "away": match.away,
                "market": market,
                "selection": sel,
                "odds": odds,
                "model_prob": _clean(a.model_prob) if a else None,
                "vig_free_prob": _clean(a.vig_free_prob) if a else None,
                "edge": _clean(a.edge) if a else None,
                "ev": _clean(a.expected_value) if a else None,
                "is_value": bool(a.is_value) if a else False,
                "reason": a.reason if a else "Model produced no estimate.",
                "band_half_width": _clean(band),
                "form_home": home_seq[-10:],
                "form_away": away_seq[-10:],
                "streak_home": _streak(home_seq),
                "streak_away": _streak(away_seq),
                "hit_l5": _clean(_selection_hit_rates(sel, home_seq, away_seq, 5)),
                "hit_l10": _clean(_selection_hit_rates(sel, home_seq, away_seq, 10)),
            }
            payload["rows"].append(row)

    payload["summary"] = {
        "n_rows": len(payload["rows"]),
        "n_value": sum(1 for r in payload["rows"] if r["is_value"]),
        "message": (
            "Screener rows are research context, not recommendations. "
            f"{sum(1 for r in payload['rows'] if r['is_value'])} of "
            f"{len(payload['rows'])} selections clear the value threshold; "
            "'no bet' remains the normal outcome."
        ),
    }
    return payload
