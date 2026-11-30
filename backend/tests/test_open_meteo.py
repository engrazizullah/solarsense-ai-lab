"""Tests for the Open-Meteo client, using a fake transport (no internet)."""

from datetime import date

import httpx2
import pytest

from app.services.open_meteo import WeatherFetchError, fetch_daily

REAL_RESPONSE = {
    "daily": {
        "time": ["2026-06-01", "2026-06-02", "2026-06-03"],
        "shortwave_radiation_sum": [22.75, 23.81, None],
        "temperature_2m_max": [39.8, 40.1, 41.8],
        "temperature_2m_min": [30.9, 31.3, 30.2],
        "precipitation_sum": [0.0, 0.0, 0.0],
    }
}


def fake_client(status: int, payload: dict) -> httpx2.Client:
    def handler(request: httpx2.Request) -> httpx2.Response:
        return httpx2.Response(status, json=payload)

    return httpx2.Client(transport=httpx2.MockTransport(handler))


def test_fetch_converts_mj_to_kwh_and_keeps_nulls() -> None:
    rows = fetch_daily(
        "Rahim Yar Khan",
        date(2026, 6, 1),
        date(2026, 6, 3),
        fake_client(200, REAL_RESPONSE),
    )

    assert len(rows) == 3
    assert rows[0].day == date(2026, 6, 1)
    assert rows[0].irradiance_kwh_m2 == pytest.approx(6.319, abs=0.001)
    assert rows[2].irradiance_kwh_m2 is None


def scripted_client(steps: list) -> tuple[httpx2.Client, list[int]]:
    """Each request takes the next step: a status code, or an exception to raise."""
    calls: list[int] = []

    def handler(request: httpx2.Request) -> httpx2.Response:
        step = steps[len(calls)]
        calls.append(1)
        if isinstance(step, Exception):
            raise step
        return httpx2.Response(step, json=REAL_RESPONSE if step == 200 else {})

    return httpx2.Client(transport=httpx2.MockTransport(handler)), calls


def test_server_error_retries_then_raises_clear_error() -> None:
    client, calls = scripted_client([500, 503, 500])
    waits: list[float] = []

    with pytest.raises(WeatherFetchError, match="after 3 attempt"):
        fetch_daily(
            "Lahore", date(2026, 6, 1), date(2026, 6, 3), client, sleep=waits.append
        )

    assert len(calls) == 3
    assert waits == [2.0, 4.0]  # exponential backoff


def test_timeout_is_retried_and_then_succeeds() -> None:
    # The real failure seen on GitHub Actions: Open-Meteo did not answer in time.
    client, calls = scripted_client([httpx2.ReadTimeout("slow"), 200])
    waits: list[float] = []

    rows = fetch_daily(
        "Multan", date(2026, 6, 1), date(2026, 6, 3), client, sleep=waits.append
    )

    assert len(rows) == 3
    assert len(calls) == 2
    assert waits == [2.0]


def test_rate_limit_is_retried() -> None:
    client, calls = scripted_client([429, 200])

    rows = fetch_daily(
        "Islamabad", date(2026, 6, 1), date(2026, 6, 3), client, sleep=lambda s: None
    )

    assert len(rows) == 3
    assert len(calls) == 2


def test_bad_request_is_not_retried() -> None:
    # A 400 means our request is wrong; asking again will not help.
    client, calls = scripted_client([400, 200])

    with pytest.raises(WeatherFetchError, match="after 1 attempt"):
        fetch_daily(
            "Lahore", date(2026, 6, 1), date(2026, 6, 3), client, sleep=lambda s: None
        )

    assert len(calls) == 1


def test_mismatched_lists_raise_clear_error() -> None:
    broken = {"daily": {**REAL_RESPONSE["daily"], "temperature_2m_max": [39.8]}}
    with pytest.raises(WeatherFetchError):
        fetch_daily(
            "Lahore", date(2026, 6, 1), date(2026, 6, 3), fake_client(200, broken)
        )
