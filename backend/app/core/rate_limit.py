"""A tiny in-memory rate limiter: protects the free LLM quota from abuse.

Two layers per endpoint:
- per visitor: fairness, so one person cannot use up everyone's turns;
- global: a hard cap that protects the Groq quota even if someone
  bypasses the per-visitor layer (for example by faking headers).
"""

import time
from collections import defaultdict, deque
from collections.abc import Callable

from fastapi import HTTPException, Request

MAX_TRACKED_KEYS = 10_000  # memory guard: forget idle visitors beyond this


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
        if key not in self.hits and len(self.hits) >= MAX_TRACKED_KEYS:
            self._forget_idle(now)
        hits = self.hits[key]
        while hits and now - hits[0] > self.window_s:
            hits.popleft()  # forget requests older than the window
        if len(hits) >= self.limit:
            return False
        hits.append(now)
        return True

    def _forget_idle(self, now: float) -> None:
        """Drop visitors with no request inside the window (keeps memory bounded)."""
        idle = [k for k, h in self.hits.items() if not h or now - h[-1] > self.window_s]
        for key in idle:
            del self.hits[key]


def client_key(request: Request) -> str:
    """Identify the visitor.

    In production the browser talks to Vercel, which forwards /api/* to Render.
    The server then only sees a proxy's address, so every visitor would share one
    limit. Vercel overwrites X-Forwarded-For with the real visitor IP (it cannot
    be faked through the website), so we use its first entry. Without the header
    (local development) we fall back to the socket address.
    """
    first = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    if first:
        return first
    return request.client.host if request.client else "unknown"


def _enforce(per_client: RateLimiter, overall: RateLimiter, request: Request) -> None:
    if not per_client.allow(client_key(request)):
        raise HTTPException(
            429, "Too many requests. Please wait a minute and try again."
        )
    if not overall.allow("*"):
        raise HTTPException(
            429, "The assistant is busy right now. Please try again in a minute."
        )


ask_limiter = RateLimiter(limit=10, window_s=60)
ask_global_limiter = RateLimiter(limit=40, window_s=60)


def limit_ask(request: Request) -> None:
    """FastAPI dependency: 10 questions per minute per visitor, 40 in total."""
    _enforce(ask_limiter, ask_global_limiter, request)


# each agent turn uses several LLM calls, so the limits are lower
advisor_limiter = RateLimiter(limit=6, window_s=60)
advisor_global_limiter = RateLimiter(limit=20, window_s=60)


def limit_advisor(request: Request) -> None:
    """FastAPI dependency: 6 Solar Advisor turns per minute per visitor, 20 in total."""
    _enforce(advisor_limiter, advisor_global_limiter, request)


# CPU-heavy endpoints (no LLM, but slow on a small free server)
dsa_limiter = RateLimiter(limit=20, window_s=60)
dsa_global_limiter = RateLimiter(limit=60, window_s=60)


def limit_dsa(request: Request) -> None:
    """FastAPI dependency: 20 DSA runs per minute per visitor, 60 in total."""
    _enforce(dsa_limiter, dsa_global_limiter, request)


upload_limiter = RateLimiter(limit=10, window_s=60)
upload_global_limiter = RateLimiter(limit=30, window_s=60)


def limit_upload(request: Request) -> None:
    """FastAPI dependency: 10 CSV checks per minute per visitor, 30 in total."""
    _enforce(upload_limiter, upload_global_limiter, request)


# image classification: CPU work on a small server
image_limiter = RateLimiter(limit=10, window_s=60)
image_global_limiter = RateLimiter(limit=30, window_s=60)


def limit_image(request: Request) -> None:
    """FastAPI dependency: 10 photo checks per minute per visitor, 30 in total."""
    _enforce(image_limiter, image_global_limiter, request)
