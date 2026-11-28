"""Ask Solar: retrieve guide sections, then let an LLM answer from them only."""

from collections.abc import Callable
from dataclasses import dataclass

import httpx2
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.doc_chunk import DocChunk
from app.services.embeddings import Embedder

TOP_K = 4
MIN_SIMILARITY = 0.66  # measured: real questions 0.69+, off-topic up to ~0.64
GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"

NO_ANSWER = (
    "I don’t have a guide that covers this yet. "
    "For questions about your own system, please ask a qualified solar installer."
)

SYSTEM_PROMPT = """You are Ask Solar, an assistant for home solar users in Pakistan.
Rules:
- Use ONLY facts, numbers and formulas that are written in the numbered context.
  Never add your own knowledge, formulas or calculations, even if you know them.
- If the context does not directly answer the question, reply exactly:
  "I don't have a guide that covers this yet."
- Cite the sections you used like [1] or [2] after the sentence they support.
- For any hands-on electrical work, advise a qualified electrician.
- Keep it short: 2-5 sentences or a short list. Plain language."""


@dataclass(frozen=True)
class Source:
    n: int
    slug: str
    title: str
    heading: str
    content: str
    score: float  # cosine similarity: 1.0 = same meaning


@dataclass(frozen=True)
class AskResult:
    answer: str
    sources: list[Source]


class LLMError(Exception):
    """The language model could not be reached or gave an unusable reply."""


Retriever = Callable[[str], list[Source]]
LLM = Callable[[list[dict[str, str]]], str]


def retrieve(
    session: Session, embedder: Embedder, question: str, k: int = TOP_K
) -> list[Source]:
    """Find the k guide sections whose meaning is closest to the question."""
    query_vector = embedder.embed([question])[0]
    distance = DocChunk.embedding.cosine_distance(query_vector)
    rows = session.execute(
        select(DocChunk, distance.label("distance")).order_by(distance).limit(k)
    ).all()
    return [
        Source(i + 1, c.slug, c.title, c.heading, c.content, round(1 - float(d), 3))
        for i, (c, d) in enumerate(rows)
    ]


def build_messages(question: str, sources: list[Source]) -> list[dict[str, str]]:
    context = "\n\n".join(
        f"[{s.n}] {s.title} — {s.heading}\n{s.content}" for s in sources
    )
    return [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": f"Context:\n{context}\n\nQuestion: {question}"},
    ]


def answer_question(question: str, retriever: Retriever, llm: LLM) -> AskResult:
    relevant = [s for s in retriever(question) if s.score >= MIN_SIMILARITY]
    if not relevant:
        return AskResult(NO_ANSWER, [])  # no LLM call: nothing to ground the answer on
    answer = normalize_citations(llm(build_messages(question, relevant)))
    return AskResult(answer, relevant)


def normalize_citations(text: str) -> str:
    """Some models write 【2】 (full-width brackets); turn them into [2]."""
    return text.replace("【", "[").replace("】", "]")


def groq_chat(
    messages: list[dict[str, str]],
    *,
    api_key: str,
    model: str,
    client: httpx2.Client | None = None,
) -> str:
    """Call Groq's OpenAI-compatible chat API and return the reply text."""
    if not api_key:
        raise LLMError("GROQ_API_KEY is not set")
    payload: dict = {
        "model": model,
        "messages": messages,
        "temperature": 0.2,  # low = factual, consistent answers
        "max_completion_tokens": 1024,
    }
    if model.startswith("openai/gpt-oss"):
        payload["reasoning_effort"] = "low"  # these models "think" first; keep it quick
    http = client or httpx2.Client(timeout=30.0)
    try:
        response = http.post(
            GROQ_URL, headers={"Authorization": f"Bearer {api_key}"}, json=payload
        )
        response.raise_for_status()
        text = response.json()["choices"][0]["message"]["content"]
        if not text or not text.strip():
            raise ValueError("empty reply")
        return text.strip()
    except (httpx2.HTTPError, KeyError, IndexError, TypeError, ValueError) as exc:
        raise LLMError("Groq request failed") from exc
    finally:
        if client is None:
            http.close()
