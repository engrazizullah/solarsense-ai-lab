"""Solar Advisor tests: a scripted fake LLM drives the real LangGraph graph."""

import itertools
import json
from typing import cast, get_args

from fastapi.testclient import TestClient
from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from langchain_core.messages import AIMessage
from sqlalchemy.orm import Session

from app.agent.graph import GAVE_UP, build_graph, run_advisor
from app.agent.tools import CityName, make_tools, rate_day
from app.api.routes.advisor import get_chat_model, get_tools
from app.core.rate_limit import limit_advisor
from app.main import app
from app.services.open_meteo import CITIES
from app.services.rag import Source


class ScriptedModel(GenericFakeChatModel):
    """Replays fixed replies; bind_tools is a no-op so the graph can use it."""

    def bind_tools(self, tools, **kwargs):
        return self


def call(name: str, args: dict, call_id: str = "call_1") -> AIMessage:
    return AIMessage(
        content="",
        tool_calls=[{"name": name, "args": args, "id": call_id, "type": "tool_call"}],
    )


def fake_retriever(score: float):
    source = Source(
        1, "solar-earthing-safety", "Solar earthing", "The earth pit", "Aim low.", score
    )
    return lambda q: [source]


def tools(score: float = 0.8):
    return make_tools(
        session=cast(Session, None), retriever=fake_retriever(score)
    )  # these tests never touch the DB


def by_name(name: str, score: float = 0.8):
    return next(t for t in tools(score) if t.name == name)


def test_city_literal_matches_pipeline_cities():
    assert set(get_args(CityName)) == set(CITIES)


def test_estimate_solar_output_math():
    result = json.loads(
        by_name("estimate_solar_output").invoke({"system_kw": 5, "sun_hours": 3.2})
    )
    assert result["daily_kwh"] == 12.8
    assert result["monthly_kwh_30_days"] == 384


def test_battery_tool_uses_battery_service():
    result = json.loads(
        by_name("size_battery_bank").invoke({"load_watts": 600, "backup_hours": 4})
    )
    assert result["chemistry"] == "lifepo4"
    assert result["energy_needed_wh"] == 2400


def test_guide_search_drops_weak_matches():
    assert (
        by_name("search_solar_guides", score=0.3).invoke({"query": "biryani"})
        == "No guide covers this."
    )
    assert "/blog/solar-earthing-safety" in by_name("search_solar_guides").invoke(
        {"query": "earth pit"}
    )


def test_agent_calls_tool_then_answers():
    model = ScriptedModel(
        messages=iter(
            [
                call("size_battery_bank", {"load_watts": 600, "backup_hours": 4}),
                AIMessage(content="You need about a 2.9 kWh LiFePO4 bank."),
            ]
        )
    )
    result = run_advisor(
        build_graph(model, tools()),
        [{"role": "user", "content": "Battery for 600 W, 4 h?"}],
    )
    assert result.answer == "You need about a 2.9 kWh LiFePO4 bank."
    assert [s.tool for s in result.steps] == ["size_battery_bank"]
    assert "battery_wh" in result.steps[0].result


def test_bad_tool_input_goes_back_to_the_model_not_crash():
    model = ScriptedModel(
        messages=iter(
            [
                call("size_battery_bank", {"load_watts": -5, "backup_hours": 4}),
                AIMessage(content="Please give a positive load."),
            ]
        )
    )
    result = run_advisor(
        build_graph(model, tools()), [{"role": "user", "content": "x"}]
    )
    assert result.answer == "Please give a positive load."
    assert result.steps[0].tool == "size_battery_bank"


def test_endless_tool_loop_is_stopped():
    loop = itertools.repeat(
        call("estimate_solar_output", {"system_kw": 1, "sun_hours": 1})
    )
    result = run_advisor(
        build_graph(ScriptedModel(messages=loop), tools()),
        [{"role": "user", "content": "x"}],
    )
    assert result.answer == GAVE_UP


def test_advisor_endpoint():
    app.dependency_overrides[get_chat_model] = lambda: ScriptedModel(
        messages=iter(
            [
                call("estimate_solar_output", {"system_kw": 5, "sun_hours": 5}),
                AIMessage(content="About 20 kWh a day."),
            ]
        )
    )
    app.dependency_overrides[get_tools] = tools
    app.dependency_overrides[limit_advisor] = lambda: None
    try:
        client = TestClient(app)
        ok = client.post(
            "/api/advisor",
            json={"messages": [{"role": "user", "content": "5 kW in Karachi?"}]},
        )
        assert ok.status_code == 200
        assert ok.json()["steps"][0]["tool"] == "estimate_solar_output"
        bad = client.post(
            "/api/advisor", json={"messages": [{"role": "assistant", "content": "hi"}]}
        )
        assert bad.status_code == 422
    finally:
        app.dependency_overrides.clear()


def test_rate_day_compares_with_recent_average():
    assert rate_day(3.2, 4.0) == "below average"
    assert rate_day(4.1, 4.0) == "about average"
    assert rate_day(4.5, 4.0) == "above average"
