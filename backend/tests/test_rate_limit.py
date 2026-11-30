"""Rate limiting behind proxies (Vercel -> Render -> app)."""

import pytest
from fastapi import HTTPException
from starlette.requests import Request

from app.core import rate_limit
from app.core.rate_limit import RateLimiter, _enforce, client_key


def make_request(forwarded: str | None = None, peer: str = "10.0.0.9") -> Request:
    headers = [(b"x-forwarded-for", forwarded.encode())] if forwarded else []
    return Request({"type": "http", "headers": headers, "client": (peer, 1234)})


def test_client_key_uses_first_forwarded_ip() -> None:
    # Vercel puts the visitor first; proxies behind it append their own address.
    assert client_key(make_request("203.0.113.7, 10.1.2.3")) == "203.0.113.7"


def test_client_key_falls_back_to_socket_address() -> None:
    assert client_key(make_request(None, peer="127.0.0.1")) == "127.0.0.1"


def test_visitors_behind_the_same_proxy_get_separate_limits() -> None:
    # The bug this fixes: on Render every request arrives from the proxy's IP,
    # so one busy visitor used to block everyone.
    per_client = RateLimiter(limit=2, window_s=60, clock=lambda: 0.0)
    overall = RateLimiter(limit=100, window_s=60, clock=lambda: 0.0)

    for _ in range(2):
        _enforce(per_client, overall, make_request("203.0.113.7"))
    with pytest.raises(HTTPException) as blocked:
        _enforce(per_client, overall, make_request("203.0.113.7"))
    assert blocked.value.status_code == 429

    _enforce(per_client, overall, make_request("198.51.100.4"))  # still allowed


def test_global_cap_holds_even_with_faked_ips() -> None:
    per_client = RateLimiter(limit=5, window_s=60, clock=lambda: 0.0)
    overall = RateLimiter(limit=3, window_s=60, clock=lambda: 0.0)

    for i in range(3):
        _enforce(per_client, overall, make_request(f"192.0.2.{i}"))
    with pytest.raises(HTTPException) as blocked:
        _enforce(per_client, overall, make_request("192.0.2.99"))
    assert blocked.value.status_code == 429


def test_idle_visitors_are_forgotten(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(rate_limit, "MAX_TRACKED_KEYS", 3)
    now = [0.0]
    limiter = RateLimiter(limit=5, window_s=60, clock=lambda: now[0])
    for ip in ("a", "b", "c"):
        limiter.allow(ip)

    now[0] = 120  # all three are idle now
    limiter.allow("d")

    assert set(limiter.hits) == {"d"}
