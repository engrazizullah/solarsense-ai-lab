import httpx2
import pytest
from fastapi.testclient import TestClient

from app.api.routes.ask import get_llm, get_retriever
from app.core.rate_limit import RateLimiter, limit_ask
from app.main import app
from app.services.rag import (
    NO_ANSWER,
    LLMError,
    Source,
    answer_question,
    build_messages,
    groq_chat,
    normalize_citations,
)


def make_source(n: int, score: float) -> Source:
    return Source(
        n,
        "solar-earthing-safety",
        "Solar earthing",
        "The earth pit",
        "Aim below about 5 ohm.",
        score,
    )


def test_build_messages_numbers_context_and_keeps_question():
    messages = build_messages("What resistance?", [make_source(1, 0.8)])
    assert messages[0]["role"] == "system"
    assert "[1] Solar earthing — The earth pit" in messages[1]["content"]
    assert messages[1]["content"].endswith("Question: What resistance?")


def test_low_similarity_means_no_llm_call():
    def llm(_messages):
        raise AssertionError("LLM must not be called without relevant context")

    result = answer_question(
        "How do I cook rice?", lambda q: [make_source(1, 0.2)], llm
    )
    assert result.answer == NO_ANSWER
    assert result.sources == []


def test_relevant_sources_are_passed_to_llm():
    seen = {}

    def llm(messages):
        seen["prompt"] = messages[1]["content"]
        return "Aim for a low value [1]."

    result = answer_question(
        "Earth pit?", lambda q: [make_source(1, 0.8), make_source(2, 0.3)], llm
    )
    assert result.answer == "Aim for a low value [1]."
    assert [s.n for s in result.sources] == [1]  # the weak match was dropped
    assert "[2]" not in seen["prompt"]


def fake_groq(status: int, payload: dict) -> httpx2.Client:
    return httpx2.Client(
        transport=httpx2.MockTransport(
            lambda req: httpx2.Response(status, json=payload)
        )
    )


def test_groq_chat_reads_reply():
    payload = {"choices": [{"message": {"content": " Hello [1] "}}]}
    reply = groq_chat(
        [], api_key="test", model="openai/gpt-oss-20b", client=fake_groq(200, payload)
    )
    assert reply == "Hello [1]"


@pytest.mark.parametrize(
    "status, payload",
    [
        (500, {}),
        (200, {"choices": []}),
        (200, {"choices": [{"message": {"content": ""}}]}),
    ],
)
def test_groq_chat_errors_become_llm_error(status, payload):
    with pytest.raises(LLMError):
        groq_chat([], api_key="test", model="m", client=fake_groq(status, payload))


def test_groq_chat_without_key():
    with pytest.raises(LLMError):
        groq_chat([], api_key="", model="m")


def test_rate_limiter_blocks_then_recovers():
    now = [0.0]
    limiter = RateLimiter(limit=2, window_s=60, clock=lambda: now[0])
    assert limiter.allow("ip") and limiter.allow("ip")
    assert not limiter.allow("ip")
    now[0] = 61
    assert limiter.allow("ip")


@pytest.fixture
def client():
    app.dependency_overrides[get_retriever] = lambda: lambda q: [make_source(1, 0.8)]
    app.dependency_overrides[limit_ask] = lambda: None
    app.dependency_overrides[get_llm] = lambda: lambda messages: "unused"
    yield TestClient(app)
    app.dependency_overrides.clear()


def test_ask_endpoint_returns_answer_and_sources(client):
    app.dependency_overrides[get_llm] = lambda: lambda messages: "Keep it low [1]."
    response = client.post("/api/ask", json={"question": "What earth resistance?"})
    assert response.status_code == 200
    body = response.json()
    assert body["answer"] == "Keep it low [1]."
    assert body["sources"][0]["slug"] == "solar-earthing-safety"


def test_ask_endpoint_hides_llm_errors(client):
    def broken(_messages):
        raise LLMError("secret detail")

    app.dependency_overrides[get_llm] = lambda: broken
    response = client.post("/api/ask", json={"question": "What earth resistance?"})
    assert response.status_code == 503
    assert "secret" not in response.text


def test_ask_endpoint_validates_question(client):
    assert client.post("/api/ask", json={"question": "hi"}).status_code == 422


def test_full_width_citations_are_normalized():
    assert normalize_citations("Size the cable 【2】.") == "Size the cable [2]."
