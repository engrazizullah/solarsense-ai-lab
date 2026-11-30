"""Solar System Planner: seasonal load, the two panel checks, the API."""

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.api.routes.solar import get_sun_provider, load_monthly_sun
from app.main import app
from app.schemas.battery import BatteryRequest
from app.schemas.solar import Appliance, SolarPlanRequest
from app.services.battery import size_battery
from app.services.solar_planner import plan_solar, standard_inverter_kw

# Real data shape: average kWh/m² per calendar month. Summer (Apr–Sep) = 6.5,
# winter (Nov–Feb) = 3.0, March and October = 5.0.
MONTHLY = {m: 5.0 for m in range(1, 13)} | {m: 6.5 for m in (4, 5, 6, 7, 8, 9)}
MONTHLY |= {m: 3.0 for m in (11, 12, 1, 2)}


def item(name, watts, qty, hours, season="all_year", daytime=False, backup=False):
    return Appliance(
        name=name,
        watts=watts,
        quantity=qty,
        hours_per_day=hours,
        season=season,
        daytime=daytime,
        backup=backup,
    )


HOME = [
    item("AC", 1200, 1, 8, "summer", daytime=True),
    item("Fan", 80, 4, 10, "summer", daytime=True, backup=True),
    item("LED", 12, 8, 6, backup=True),
    item("Fridge", 150, 1, 12, daytime=True, backup=True),
]


def plan(appliances, **kwargs):
    request = SolarPlanRequest(city="Lahore", appliances=appliances, **kwargs)
    return plan_solar(request, MONTHLY)


def test_summer_load_includes_ac_and_winter_does_not() -> None:
    summer, winter = plan(HOME).seasons

    assert summer.daily_kwh == 15.18  # AC 9.6 + fans 3.2 + LED 0.58 + fridge 1.8
    assert winter.daily_kwh == 2.38  # only LED + fridge run all year
    assert summer.solar_window == "8 AM – 4 PM"
    assert winter.solar_window == "9 AM – 3 PM"
    assert summer.sun_hours == 6.5  # real summer average, not the 8-hour window


def test_panels_sized_for_summer_energy() -> None:
    result = plan(HOME)
    summer, winter = result.seasons

    assert result.design_season == "summer"
    assert result.design_reason == "energy"
    # 15.18 kWh / (6.5 sun-hours × 0.8) = 2.92 kW → 5 × 585 W
    assert summer.energy_check_kw == 2.92
    assert result.panels == 5
    assert summer.coverage_pct is not None and summer.coverage_pct >= 100
    assert winter.coverage_pct is not None and winter.coverage_pct > 200  # no AC


def test_midday_check_can_decide_the_size() -> None:
    # A 1.5 kW AC for only 2 hours: little energy, but panels must carry it at noon.
    result = plan([item("AC", 1500, 1, 2, "summer", daytime=True)])
    summer = result.seasons[0]

    assert summer.energy_check_kw == 0.58  # 3 kWh / 5.2
    assert summer.midday_check_kw == 2.0  # 1.5 kW / 0.75 midday output
    assert result.design_reason == "midday_load"
    assert result.required_kw == 2.0


def test_winter_can_be_the_design_season() -> None:
    result = plan([item("Geyser", 2000, 1, 3, "winter")])
    summer, winter = result.seasons

    assert result.design_season == "winter"
    assert summer.coverage_pct is None  # nothing runs in summer
    assert winter.daily_kwh == 6.0


def test_daytime_energy_is_capped_by_the_window() -> None:
    summer, winter = plan(HOME).seasons
    # AC 1.2 kW × 8 h + fans 0.32 kW × 8 h (of 10) + fridge 0.15 kW × 8 h (of 12)
    assert summer.daytime_kwh == 13.36
    assert winter.daytime_kwh == 0.9  # fridge 0.15 kW × 6-hour winter window


def test_inverter_covers_surge_and_panels() -> None:
    # summer peak 1,766 W × 1.25 = 2.2 kW; 2.925 kW panels / 1.3 = 2.25 kW → 3 kW
    assert plan(HOME).inverter_kw == 3.0


def test_standard_inverter_sizes() -> None:
    assert standard_inverter_kw(7) == 8
    assert standard_inverter_kw(10) == 10
    assert standard_inverter_kw(55) == 60


def test_battery_covers_ticked_items_in_the_bigger_season() -> None:
    result = plan(HOME, backup_hours=4, system_voltage=24)
    assert result.backup_load_w == 566  # summer: fans 320 + LED 96 + fridge 150
    assert result.battery == size_battery(
        BatteryRequest(load_watts=566, backup_hours=4, system_voltage=24)
    )


def test_no_backup_items_means_no_battery() -> None:
    assert plan([item("AC", 1200, 1, 8, "summer", daytime=True)]).battery is None


def test_zero_hours_everywhere_is_rejected() -> None:
    with pytest.raises(ValidationError):
        SolarPlanRequest(city="Lahore", appliances=[item("Fan", 80, 1, 0)])


class FakeSession:
    def __init__(self, rows):
        self.rows = rows

    def execute(self, _stmt):
        return self.rows


def test_monthly_sun_needs_all_twelve_months() -> None:
    full = [(m, v) for m, v in MONTHLY.items()]
    assert load_monthly_sun(FakeSession(full), "Lahore") == MONTHLY
    assert load_monthly_sun(FakeSession(full[:11]), "Lahore") is None


@pytest.fixture
def client():
    app.dependency_overrides[get_sun_provider] = lambda: lambda city: MONTHLY
    yield TestClient(app)
    app.dependency_overrides.clear()


BODY = {
    "city": "Karachi",
    "appliances": [
        {
            "name": "Fan",
            "watts": 80,
            "quantity": 3,
            "hours_per_day": 12,
            "season": "summer",
            "daytime": True,
            "backup": True,
        }
    ],
}


def test_plan_endpoint(client) -> None:
    response = client.post("/api/solar/plan", json=BODY)
    assert response.status_code == 200
    body = response.json()
    assert [s["season"] for s in body["seasons"]] == ["summer", "winter"]
    assert body["design_season"] == "summer"
    assert body["battery"]["chemistry"] == "lifepo4"


def test_bad_season_or_city_is_rejected(client) -> None:
    bad_season = {**BODY, "appliances": [{**BODY["appliances"][0], "season": "spring"}]}
    assert client.post("/api/solar/plan", json=bad_season).status_code == 422
    assert (
        client.post("/api/solar/plan", json={**BODY, "city": "Atlantis"}).status_code
        == 422
    )


def test_missing_sunlight_data_returns_503(client) -> None:
    app.dependency_overrides[get_sun_provider] = lambda: lambda city: None
    assert client.post("/api/solar/plan", json=BODY).status_code == 503
