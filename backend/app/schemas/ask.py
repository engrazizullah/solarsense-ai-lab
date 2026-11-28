from pydantic import BaseModel, Field

from app.services.rag import AskResult


class AskRequest(BaseModel):
    question: str = Field(min_length=3, max_length=500)


class SourceOut(BaseModel):
    n: int
    slug: str
    title: str
    heading: str
    score: float
    snippet: str


class AskResponse(BaseModel):
    answer: str
    sources: list[SourceOut]

    @classmethod
    def from_result(cls, result: AskResult) -> "AskResponse":
        return cls(
            answer=result.answer,
            sources=[
                SourceOut(
                    n=s.n,
                    slug=s.slug,
                    title=s.title,
                    heading=s.heading,
                    score=s.score,
                    snippet=s.content[:220] + ("…" if len(s.content) > 220 else ""),
                )
                for s in result.sources
            ],
        )
