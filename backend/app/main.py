"""SolarSense AI Lab — FastAPI entry point."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.api.routes import (
    advisor,
    ask,
    battery,
    clusters,
    dsa,
    forecast,
    panel_doctor,
    python_core,
    solar,
    weather,
)
from app.core.body_limit import BodySizeLimit
from app.core.config import get_settings
from app.core.logging import setup_logging


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Start background jobs on startup; stop them cleanly on shutdown."""
    setup_logging()
    scheduler = None
    if get_settings().enable_scheduler:
        from app.core.scheduler import start_scheduler

        scheduler = start_scheduler()
    yield
    if scheduler is not None:
        scheduler.shutdown(wait=False)


app = FastAPI(title="SolarSense AI Lab API", version="0.1.0", lifespan=lifespan)
# 5 MB file + room for the multipart wrapper; checked before the body is read
app.add_middleware(
    BodySizeLimit,
    max_bytes=6 * 1024 * 1024,
    paths={"/api/python-core/profile", "/api/panel-doctor/check"},
)
app.include_router(battery.router)
app.include_router(solar.router)
app.include_router(python_core.router)
app.include_router(weather.router)
app.include_router(forecast.router)
app.include_router(ask.router)
app.include_router(advisor.router)
app.include_router(dsa.router)
app.include_router(clusters.router)
app.include_router(panel_doctor.router)


@app.get("/health")
def health() -> dict[str, str]:
    """Return a simple status so CI and the server can check the API is alive."""
    return {"status": "ok"}
