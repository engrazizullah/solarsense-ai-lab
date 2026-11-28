"""A tiny in-memory rate limiter: protects the free LLM quota from abuse."""

import time
from collections import defaultdict, deque
from collections.abc import Callable

from fastapi import HTTPException, Request


class RateLimiter:
    def __init__(
        self, limit: int, window_s: float, clock: Callable[[], float] = time.monotonic
    ) -> None:
        self.limit = limit
        self.window_s = window_s
        self.clock = clock
        self.hits: dict[str, deque[float]] = defaultdict(deque)

    def allow(self, key: str) -> bool:
        now = self.clock()
        hits = self.hits[key]
        while hits and now - hits[0] > self.window_s:
            hits.popleft()  # forget requests older than the window
        if len(hits) >= self.limit:
            return False
        hits.append(now)
        return True


ask_limiter = RateLimiter(limit=10, window_s=60)


def limit_ask(request: Request) -> None:
    """FastAPI dependency: max 10 questions per minute per client IP."""
    key = request.client.host if request.client else "unknown"
    if not ask_limiter.allow(key):
        raise HTTPException(
            429, "Too many questions. Please wait a minute and try again."
        )


advisor_limiter = RateLimiter(
    limit=6, window_s=60
)  # each agent turn uses several LLM calls


def limit_advisor(request: Request) -> None:
    """FastAPI dependency: max 6 Solar Advisor turns per minute per client IP."""
    key = request.client.host if request.client else "unknown"
    if not advisor_limiter.allow(key):
        raise HTTPException(
            429, "Too many requests. Please wait a minute and try again."
        )
