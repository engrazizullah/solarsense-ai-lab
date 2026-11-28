"""LangChain tools for the Solar Advisor. Each one wraps an existing service.

The agent never does solar maths itself: every number comes from a tool,
so answers match the rest of the site and can be tested.
"""

import json
from typing import Literal

import pandas as pd
from langchain_core.tools import BaseTool, tool
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.ml.forecast import forecast_next, load_model
from app.models.weather import WeatherDaily
from app.schemas.battery import BatteryRequest
from app.services.battery import size_battery
from app.services.rag import MIN_SIMILARITY, Retriever

CityName = Literal["Islamabad", "Karachi", "Lahore", "Multan", "Rahim Yar Khan"]
PERFORMANCE_RATIO = 0.8  # heat, dust, wiring and inverter losses


def _recent_days(session: Session, city: str, days: int) -> pd.DataFrame:
    stmt = (
        select(
            WeatherDaily.city,
            WeatherDaily.day,
            WeatherDaily.irradiance_kwh_m2,
            WeatherDaily.temp_max_c,
            WeatherDaily.precipitation_mm,
        )
        .where(WeatherDaily.city == city)
        .order_by(WeatherDaily.day.desc())
        .limit(days)
    )
    return pd.DataFrame(session.execute(stmt).mappings().all())


def rate_day(value: float, average: float) -> str:
    """Compare a day with the recent average (±10% counts as 'about average')."""
    if value >= average * 1.1:
        return "above average"
    if value <= average * 0.9:
        return "below average"
    return "about average"


def make_tools(session: Session, retriever: Retriever) -> list[BaseTool]:
    """Build the tools for one request (they share that request's DB session)."""

    @tool
    def size_battery_bank(
        load_watts: float,
        backup_hours: float,
        chemistry: Literal["lead_acid", "lifepo4", "sodium_ion"] = "lifepo4",
        system_voltage: Literal[12, 24, 48] = 24,
    ) -> str:
        """Size a home battery bank for load-shedding backup.

        load_watts: total running load in watts. backup_hours: hours of backup.
        """
        request = BatteryRequest(
            load_watts=load_watts,
            backup_hours=backup_hours,
            chemistry=chemistry,
            system_voltage=system_voltage,
        )
        return size_battery(request).model_dump_json()

    @tool
    def solar_forecast(city: CityName) -> str:
        """Predicted sunlight for the next day in a city, in kWh/m² (peak sun hours)."""
        history = _recent_days(session, city, 30)
        day, value = forecast_next(history, city, load_model())
        average = round(float(history["irradiance_kwh_m2"].mean()), 2)
        return json.dumps(
            {
                "city": city,
                "day": str(day),
                "irradiance_kwh_m2": value,
                "last_30_day_average": average,
                "rating": rate_day(value, average),  # facts, not the LLM's opinion
            }
        )

    @tool
    def city_sunlight_stats(city: CityName, days: int = 30) -> str:
        """Average, best and worst daily sunlight (kWh/m²) over the last N days."""
        frame = _recent_days(session, city, max(1, min(days, 365))).dropna(
            subset=["irradiance_kwh_m2"]
        )
        if frame.empty:
            return json.dumps({"city": city, "error": "no data"})
        values = frame["irradiance_kwh_m2"]
        return json.dumps(
            {
                "city": city,
                "days": len(frame),
                "average": round(float(values.mean()), 2),
                "sunniest": round(float(values.max()), 2),
                "cloudiest": round(float(values.min()), 2),
            }
        )

    @tool
    def estimate_solar_output(system_kw: float, sun_hours: float) -> str:
        """Estimate daily solar energy in kWh (units): system_kw × sun_hours × 0.8."""
        daily = system_kw * sun_hours * PERFORMANCE_RATIO
        return json.dumps(
            {
                "daily_kwh": round(daily, 1),
                "monthly_kwh_30_days": round(daily * 30),
                "performance_ratio": PERFORMANCE_RATIO,
            }
        )

    @tool
    def search_solar_guides(query: str) -> str:
        """Search our guides on earthing safety, batteries, panel cleaning and kWh/m².

        Use this for any safety or how-to question.
        """
        sources = [s for s in retriever(query) if s.score >= MIN_SIMILARITY][:3]
        if not sources:
            return "No guide covers this."
        return "\n\n".join(
            f"[{s.title} — {s.heading}] (link: /blog/{s.slug})\n{s.content}"
            for s in sources
        )

    return [
        size_battery_bank,
        solar_forecast,
        city_sunlight_stats,
        estimate_solar_output,
        search_solar_guides,
    ]
