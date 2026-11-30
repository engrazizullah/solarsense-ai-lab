"""Solar System Planner: size panels, inverter and battery from a seasonal load list.

Pure calculation (no web code, no database), so every number is easy to test.

Two checks decide the panel size, and the bigger one wins:
1. Energy: panels must make the season's daily kWh on an average day.
2. Midday: panels must run the daytime appliances (AC, fans, pump) at the same
   time around noon, which is how installers in Pakistan size AC-on-solar.
"""

import math
from dataclasses import dataclass

from app.schemas.battery import BatteryRequest
from app.schemas.solar import Appliance, SeasonLoad, SolarPlanRequest, SolarPlanResult
from app.services.battery import size_battery

# Share of the panels' rated output that reaches your appliances over a day.
# Typical losses: heat ~8%, dust ~5%, wiring and mismatch ~3%, inverter ~4%.
PERFORMANCE_RATIO = 0.8
# Share of rated power the panels give at midday (sun below 1000 W/m², hot cells).
MIDDAY_OUTPUT = 0.75
INVERTER_MARGIN = 1.25  # headroom for motor start-up surges
MAX_DC_AC_RATIO = 1.3  # panels may be up to 30% larger than the inverter
PANEL_AREA_M2 = 2.6  # one ~585 W panel is about 2.28 m × 1.13 m
DAYS_PER_MONTH = 30
INVERTER_SIZES_KW = (1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50)


@dataclass(frozen=True)
class SeasonSpec:
    name: str  # "summer" | "winter"
    months: tuple[int, ...]
    months_label: str
    window_start: int  # hour of day
    window_end: int

    @property
    def window_hours(self) -> int:
        return self.window_end - self.window_start

    @property
    def window_label(self) -> str:
        def fmt(h: int) -> str:
            return f"{h % 12 or 12} {'AM' if h < 12 else 'PM'}"

        return f"{fmt(self.window_start)} – {fmt(self.window_end)}"


SUMMER = SeasonSpec("summer", (4, 5, 6, 7, 8, 9), "Apr–Sep", 8, 16)
WINTER = SeasonSpec("winter", (11, 12, 1, 2), "Nov–Feb", 9, 15)


def season_sun_hours(monthly: dict[int, float], spec: SeasonSpec) -> float:
    """Average of the real monthly sunlight for the season's months."""
    return sum(monthly[m] for m in spec.months) / len(spec.months)


def standard_inverter_kw(needed_kw: float) -> float:
    """Round up to a size you can actually buy."""
    for size in INVERTER_SIZES_KW:
        if size >= needed_kw:
            return float(size)
    return float(math.ceil(needed_kw / 10) * 10)


def _in_season(item: Appliance, spec: SeasonSpec) -> bool:
    return item.season in ("all_year", spec.name)


def _season_load(items: list[Appliance], spec: SeasonSpec, sun: float) -> dict:
    used = [a for a in items if _in_season(a, spec)]
    daytime = [a for a in used if a.daytime]
    daily_kwh = sum(a.watts * a.quantity * a.hours_per_day for a in used) / 1000
    daytime_load_w = sum(a.watts * a.quantity for a in daytime)
    energy_check_kw = daily_kwh / (sun * PERFORMANCE_RATIO)
    midday_check_kw = daytime_load_w / 1000 / MIDDAY_OUTPUT
    return {
        "season": spec.name,
        "months": spec.months_label,
        "solar_window": spec.window_label,
        "sun_hours": round(sun, 2),
        "daily_kwh": round(daily_kwh, 2),
        "monthly_kwh": round(daily_kwh * DAYS_PER_MONTH),
        "peak_load_w": round(sum(a.watts * a.quantity for a in used)),
        "daytime_load_w": round(daytime_load_w),
        # a daytime item can only use the window's hours directly from the panels
        "daytime_kwh": round(
            sum(
                a.watts * a.quantity * min(a.hours_per_day, spec.window_hours)
                for a in daytime
            )
            / 1000,
            2,
        ),
        "energy_check_kw": round(energy_check_kw, 2),
        "midday_check_kw": round(midday_check_kw, 2),
        "panels_needed_kw": round(max(energy_check_kw, midday_check_kw), 2),
    }


def plan_solar(
    request: SolarPlanRequest, monthly_sun: dict[int, float]
) -> SolarPlanResult:
    """Turn an appliance list into panels, inverter and a backup battery."""
    loads = [
        _season_load(request.appliances, spec, season_sun_hours(monthly_sun, spec))
        for spec in (SUMMER, WINTER)
    ]
    design = max(loads, key=lambda s: s["panels_needed_kw"])
    required_kw = design["panels_needed_kw"]
    reason = (
        "midday_load"
        if design["midday_check_kw"] > design["energy_check_kw"]
        else "energy"
    )

    panels = math.ceil(required_kw * 1000 / request.panel_watts)
    installed_kw = panels * request.panel_watts / 1000
    peak_w = max(s["peak_load_w"] for s in loads)
    inverter_kw = standard_inverter_kw(
        max(peak_w * INVERTER_MARGIN / 1000, installed_kw / MAX_DC_AC_RATIO)
    )

    seasons = []
    for s in loads:
        units = round(
            installed_kw * s["sun_hours"] * PERFORMANCE_RATIO * DAYS_PER_MONTH
        )
        coverage = None
        if s["monthly_kwh"] > 0:
            coverage = round(min(999.0, 100 * units / s["monthly_kwh"]), 1)
        seasons.append(SeasonLoad(**s, units_per_month=units, coverage_pct=coverage))

    # Battery covers the ticked items in whichever season needs more backup.
    backup_load_w = max(
        sum(
            a.watts * a.quantity
            for a in request.appliances
            if a.backup and _in_season(a, spec)
        )
        for spec in (SUMMER, WINTER)
    )
    battery = None
    if backup_load_w > 0:
        battery = size_battery(
            BatteryRequest(
                load_watts=backup_load_w,
                backup_hours=request.backup_hours,
                system_voltage=request.system_voltage,
                chemistry=request.chemistry,
            )
        )

    return SolarPlanResult(
        city=request.city,
        performance_ratio=PERFORMANCE_RATIO,
        midday_output=MIDDAY_OUTPUT,
        seasons=seasons,
        design_season=design["season"],
        design_reason=reason,
        required_kw=required_kw,
        panel_watts=request.panel_watts,
        panels=panels,
        installed_kw=round(installed_kw, 2),
        panel_area_m2=round(panels * PANEL_AREA_M2, 1),
        inverter_kw=inverter_kw,
        backup_load_w=round(backup_load_w),
        battery=battery,
    )
