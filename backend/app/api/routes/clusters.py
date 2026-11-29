"""Usage Patterns: day types discovered by K-Means (unsupervised learning)."""

from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, model_validator

from app.ml.clusters import classify, load_model, load_report

router = APIRouter(prefix="/api/clusters", tags=["Usage Patterns"])
NOT_READY = "Day-type model is not available."


class DayWeather(BaseModel):
    irradiance_kwh_m2: float = Field(ge=0, le=12)
    temp_max_c: float = Field(ge=-30, le=60)
    temp_min_c: float = Field(ge=-40, le=50)
    precipitation_mm: float = Field(ge=0, le=500)

    @model_validator(mode="after")
    def min_not_above_max(self) -> "DayWeather":
        if self.temp_min_c > self.temp_max_c:
            raise ValueError("temp_min_c must not be above temp_max_c")
        return self


@router.get("/report")
def report() -> dict[str, Any]:
    try:
        return load_report()
    except FileNotFoundError:
        raise HTTPException(503, NOT_READY) from None


@router.post("/classify")
def classify_day(body: DayWeather) -> dict[str, Any]:
    try:
        bundle = load_model()
    except FileNotFoundError:
        raise HTTPException(503, NOT_READY) from None
    return classify(
        bundle,
        body.irradiance_kwh_m2,
        body.temp_max_c,
        body.temp_min_c,
        body.precipitation_mm,
    )
