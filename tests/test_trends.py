"""Tests for the screener/trends payload and its honesty guarantees."""

import json

import pytest

from bet_assistant.language import find_forbidden
from bet_assistant.trends import (
    _selection_hit_rates,
    _streak,
    _team_sequences,
    run_screener,
)


@pytest.mark.parametrize("sport", ["football", "basketball", "tennis"])
def test_screener_shape_and_strict_json(sport):
    payload = run_screener(sport)
    # Strict JSON: NaN must never leak to the browser.
    json.dumps(payload, allow_nan=False)
    assert payload["sport"] == sport
    assert payload["error"] is None
    assert payload["rows"], "expected a populated slate"
    assert payload["summary"]["n_rows"] == len(payload["rows"])

    for row in payload["rows"]:
        assert row["odds"] > 1.0
        # Form comes from history or is honestly absent — never fabricated.
        assert isinstance(row["form_home"], list)
        for r in row["form_home"] + row["form_away"]:
            assert r in ("W", "D", "L")
        if row["hit_l10"] is not None:
            assert 0.0 <= row["hit_l10"] <= 1.0


@pytest.mark.parametrize("sport", ["football", "basketball", "tennis"])
def test_screener_carries_no_certainty_language(sport):
    payload = run_screener(sport)
    blobs = [payload["notice"], payload["disclaimer"],
             payload["summary"]["message"]]
    blobs += [row["reason"] for row in payload["rows"]]
    for text in blobs:
        assert not find_forbidden(text), f"forbidden certainty term in: {text!r}"


def test_screener_value_flags_match_edge_threshold():
    payload = run_screener("basketball")
    for row in payload["rows"]:
        if row["is_value"]:
            assert row["edge"] is not None and row["edge"] > 0


def test_unsupported_sport_raises():
    with pytest.raises(ValueError):
        run_screener("cricket")


def test_streak_and_hit_rate_helpers():
    assert _streak([]) is None
    assert _streak(["L", "W", "W"]) == "W2"
    assert _streak(["W", "L"]) == "L1"
    home = ["W", "W", "L", "W", "W"]
    away = ["L", "L", "W", "L", "L"]
    assert _selection_hit_rates("home", home, away, 5) == pytest.approx(0.8)
    assert _selection_hit_rates("away", home, away, 5) == pytest.approx(0.2)
    assert _selection_hit_rates("home", [], away, 5) is None


def test_team_sequences_built_from_history():
    from datetime import date
    from bet_assistant.data.providers import MockProvider
    from bet_assistant.data.schema import Sport

    provider = MockProvider(seed=42)
    results = provider.get_results(Sport.BASKETBALL, date(2025, 1, 1), date(2025, 1, 15))
    seqs = _team_sequences(results)
    assert seqs, "teams recur across days, so sequences must accumulate"
    total = sum(len(v) for v in seqs.values())
    # Every settled two-way match contributes exactly two entries.
    assert total == 2 * len(results)
