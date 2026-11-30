"""Solar System Planner endpoint."""

from collections.abc import Callable

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import extract, func, select
from sqlalchemy.orm import Session

from app.db.session import get_session
from app.models.weather import WeatherDaily
from app.schemas.solar import SolarPlanRequest, SolarPlanResult
from app.services.solar_planner import plan_solar

router = APIRouter(prefix="/api/solar", tags=["Solar Planner"])

SunProvider = Callable[[str], dict[int, float] | None]


def load_monthly_sun(session: Session, city: str) -> dict[int, float] | None:
    """Average daily sunlight (kWh/m²) per calendar month, from 3 years of data."""
    month = extract("month", WeatherDaily.day)
    stmt = (
        select(month, func.avg(WeatherDaily.irradiance_kwh_m2))
        .where(WeatherDaily.city == city, WeatherDaily.irradiance_kwh_m2.is_not(None))
        .group_by(month)
    )
    monthly = {int(m): float(avg) for m, avg in session.execute(stmt)}
    return monthly if len(monthly) == 12 else None  # need every month of the year


def get_sun_provider(session: Session = Depends(get_session)) -> SunProvider:
    return lambda city: load_monthly_sun(session, city)


@router.post("/plan", response_model=SolarPlanResult)
def plan(
    request: SolarPlanRequest, sun_for: SunProvider = Depends(get_sun_provider)
) -> SolarPlanResult:
    """Size panels, inverter and battery from a seasonal appliance list."""
    monthly = sun_for(request.city)
    if monthly is None:
        raise HTTPException(503, "Sunlight data for this city is not ready yet.")
    return plan_solar(request, monthly)
