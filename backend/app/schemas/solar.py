"""Input and output shapes for the Solar System Planner."""

from typing import Literal

from pydantic import BaseModel, Field, model_validator

from app.schemas.battery import BatteryResult, Chemistry

CityName = Literal["Islamabad", "Karachi", "Lahore", "Multan", "Rahim Yar Khan"]
Season = Literal["all_year", "summer", "winter"]


class Appliance(BaseModel):
    name: str = Field(min_length=1, max_length=40)
    watts: float = Field(gt=0, le=20_000, description="Running power of one unit")
    quantity: int = Field(ge=1, le=100)
    hours_per_day: float = Field(ge=0, le=24)
    season: Season = Field("all_year", description="When is it used?")
    daytime: bool = Field(False, description="Runs during the solar window?")
    backup: bool = Field(False, description="Keep running during load-shedding?")


class SolarPlanRequest(BaseModel):
    city: CityName
    appliances: list[Appliance] = Field(min_length=1, max_length=40)
    panel_watts: int = Field(585, ge=300, le=800)
    backup_hours: float = Field(4, gt=0, le=24)
    system_voltage: Literal[12, 24, 48] = 48
    chemistry: Chemistry = Chemistry.LIFEPO4

    @model_validator(mode="after")
    def uses_some_energy(self) -> "SolarPlanRequest":
        if sum(a.watts * a.quantity * a.hours_per_day for a in self.appliances) <= 0:
            raise ValueError("Add the hours each appliance runs per day.")
        return self


class SeasonLoad(BaseModel):
    season: Literal["summer", "winter"]
    months: str  # e.g. "Apr–Sep"
    solar_window: str  # e.g. "8 AM – 4 PM"
    sun_hours: float  # real average kWh/m² per day = equivalent full-power hours
    daily_kwh: float
    monthly_kwh: float
    peak_load_w: float  # everything in this season running at once
    daytime_load_w: float  # daytime items running together at midday
    daytime_kwh: float  # energy used inside the solar window
    panels_needed_kw: float  # the larger of the two checks below
    energy_check_kw: float  # daily energy ÷ (sun-hours × losses)
    midday_check_kw: float  # daytime load ÷ midday panel output
    units_per_month: float  # what the chosen system makes in this season
    coverage_pct: float | None  # production ÷ use (None if no load this season)


class SolarPlanResult(BaseModel):
    city: CityName
    performance_ratio: float
    midday_output: float
    seasons: list[SeasonLoad]
    design_season: Literal["summer", "winter"]
    design_reason: Literal["energy", "midday_load"]
    required_kw: float
    panel_watts: int
    panels: int
    installed_kw: float
    panel_area_m2: float
    inverter_kw: float
    backup_load_w: float
    battery: BatteryResult | None
