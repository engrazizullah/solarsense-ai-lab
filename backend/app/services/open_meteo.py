"""Fetch daily weather and sunlight from the Open-Meteo archive API."""

import time
from collections.abc import Callable
from dataclasses import dataclass
from datetime import date

import httpx2

ARCHIVE_URL = "https://archive-api.open-meteo.com/v1/archive"
DAILY_VARIABLES = (
    "shortwave_radiation_sum,temperature_2m_max,temperature_2m_min,precipitation_sum"
)
MJ_PER_KWH = 3.6  # 1 kWh = 3.6 MJ

# Open-Meteo is sometimes slow from shared cloud runners (GitHub Actions):
# give each call more time and retry short-lived failures with backoff.
TIMEOUT_S = 30.0
MAX_ATTEMPTS = 3
BACKOFF_S = 2.0  # waits 2 s, then 4 s

# Approximate city-centre coordinates (latitude, longitude).
CITIES: dict[str, tuple[float, float]] = {
    "Rahim Yar Khan": (28.42, 70.30),
    "Lahore": (31.55, 74.34),
    "Karachi": (24.86, 67.01),
    "Multan": (30.20, 71.47),
    "Islamabad": (33.69, 73.06),
}


class WeatherFetchError(Exception):
    """Open-Meteo could not be reached or returned unusable data."""


@dataclass(frozen=True)
class DailyWeather:
    city: str
    day: date
    irradiance_kwh_m2: float | None
    temp_max_c: float | None
    temp_min_c: float | None
    precipitation_mm: float | None


def parse_daily(city: str, daily: dict[str, list]) -> list[DailyWeather]:
    """Turn Open-Meteo's parallel lists into one record per day."""
    rows = []
    for day, radiation, t_max, t_min, rain in zip(
        daily["time"],
        daily["shortwave_radiation_sum"],
        daily["temperature_2m_max"],
        daily["temperature_2m_min"],
        daily["precipitation_sum"],
        strict=True,
    ):
        irradiance = None if radiation is None else round(radiation / MJ_PER_KWH, 3)
        rows.append(
            DailyWeather(city, date.fromisoformat(day), irradiance, t_max, t_min, rain)
        )
    return rows


def _is_retryable(exc: httpx2.HTTPError) -> bool:
    """Timeouts, dropped connections, rate limits and 5xx are worth a retry."""
    if isinstance(exc, httpx2.HTTPStatusError):
        status = exc.response.status_code
        return status == 429 or status >= 500
    return isinstance(exc, httpx2.TransportError)


def fetch_daily(
    city: str,
    start: date,
    end: date,
    client: httpx2.Client | None = None,
    *,
    attempts: int = MAX_ATTEMPTS,
    backoff_s: float = BACKOFF_S,
    sleep: Callable[[float], None] = time.sleep,
) -> list[DailyWeather]:
    """Fetch one city's daily weather between two dates (inclusive).

    Temporary failures are retried up to `attempts` times; anything else
    (bad request, malformed data) fails immediately with WeatherFetchError.
    """
    latitude, longitude = CITIES[city]
    params = {
        "latitude": latitude,
        "longitude": longitude,
        "start_date": start.isoformat(),
        "end_date": end.isoformat(),
        "daily": DAILY_VARIABLES,
        "timezone": "Asia/Karachi",
    }
    own_client = client is None
    http = client or httpx2.Client(timeout=TIMEOUT_S)
    try:
        for attempt in range(1, attempts + 1):
            try:
                response = http.get(ARCHIVE_URL, params=params)
                response.raise_for_status()
                return parse_daily(city, response.json()["daily"])
            except httpx2.HTTPError as exc:
                if attempt == attempts or not _is_retryable(exc):
                    raise WeatherFetchError(
                        f"Open-Meteo request failed for {city} after "
                        f"{attempt} attempt(s): {type(exc).__name__}"
                    ) from exc
                sleep(backoff_s * 2 ** (attempt - 1))
            except (KeyError, ValueError) as exc:
                raise WeatherFetchError(
                    f"Open-Meteo returned unusable data for {city}: "
                    f"{type(exc).__name__}"
                ) from exc
        raise WeatherFetchError(f"Open-Meteo request failed for {city}")
    finally:
        if own_client:
            http.close()
