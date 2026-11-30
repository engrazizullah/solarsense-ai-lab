"""DSA Engine: classic algorithms run on a city's real sunlight history."""

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.concurrency import run_in_threadpool
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.rate_limit import limit_dsa
from app.db.session import get_session
from app.models.weather import WeatherDaily
from app.services import dsa
from app.services.open_meteo import CITIES

router = APIRouter(prefix="/api/dsa", tags=["DSA Engine"])


def load_days(session: Session, city: str) -> list[dsa.Day]:
    stmt = (
        select(WeatherDaily.day, WeatherDaily.irradiance_kwh_m2)
        .where(WeatherDaily.city == city, WeatherDaily.irradiance_kwh_m2.is_not(None))
        .order_by(WeatherDaily.day)  # sorted by date: binary search needs this
    )
    return [dsa.Day(day, round(kwh, 2)) for day, kwh in session.execute(stmt)]


@router.get("/run", dependencies=[Depends(limit_dsa)])
async def run(
    city: str,
    k: int = Query(5, ge=1, le=20),
    window: int = Query(7, ge=2, le=30),
    threshold: float = Query(5.0, ge=1, le=8),
    session: Session = Depends(get_session),
) -> dict:
    if city not in CITIES:
        raise HTTPException(404, "Unknown city.")
    days = await run_in_threadpool(load_days, session, city)
    if len(days) < window:
        raise HTTPException(400, "Not enough data for this window yet.")
    # The naive O(n²) versions take a moment: run them off the event loop.
    result = await run_in_threadpool(dsa.analyse, days, k, window, threshold)
    return {"city": city, **result}
