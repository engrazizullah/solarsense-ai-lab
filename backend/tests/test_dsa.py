"""Every optimised algorithm must agree with its naive version."""

import random
from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient

from app.db.session import get_session
from app.main import app
from app.services import dsa


def make_days(n: int, seed: int) -> list[dsa.Day]:
    rng = random.Random(seed)
    start = date(2024, 1, 1)
    return [
        dsa.Day(start + timedelta(days=i), round(rng.uniform(1, 7), 1))
        for i in range(n)
    ]


@pytest.mark.parametrize("seed", range(20))
def test_optimised_matches_naive_on_random_data(seed):
    days = make_days(random.Random(seed).randint(10, 200), seed)
    values = [d.kwh for d in days]

    k = random.Random(seed).randint(1, 9)
    assert dsa.top_k_heap(days, k) == dsa.top_k_sort(days, k)
    assert dsa.best_window_sliding(values, k)[0] == dsa.best_window_naive(values, k)[0]
    assert dsa.best_window_sliding(values, k)[1] == pytest.approx(
        dsa.best_window_naive(values, k)[1]
    )
    assert dsa.wait_for_sunnier_stack(values) == dsa.wait_for_sunnier_naive(values)
    assert dsa.longest_streak_one_pass(values, 4.5) == dsa.longest_streak_naive(
        values, 4.5
    )

    target = days[random.Random(seed).randrange(len(days))].day
    assert dsa.binary_search(days, target)[0] == dsa.linear_search(days, target)[0]


def test_small_known_examples():
    values = [3.0, 5.0, 4.0, 6.0, 2.0]
    assert dsa.wait_for_sunnier_stack(values) == [1, 2, 1, 0, 0]  # LeetCode 739 style
    assert dsa.best_window_sliding(values, 2) == (2, 10.0)  # days 2–3: 4 + 6
    assert dsa.longest_streak_one_pass(values, 4.0) == (1, 3)  # 5, 4, 6


def test_binary_search_is_logarithmic_and_handles_missing():
    days = make_days(1024, 1)
    _, steps = dsa.binary_search(days, days[-1].day)
    assert steps <= 11  # log2(1024) + 1
    assert dsa.binary_search(days, date(1999, 1, 1)) == (-1, 10)


def test_analyse_report_on_three_years():
    days = make_days(1100, 7)
    report = dsa.analyse(days, k=5, window=7, threshold=5.0)
    assert report["n_days"] == 1100
    assert len(report["top_k"]) == 5
    assert report["search"]["binary_steps"] <= 11  # log2(1100) ≈ 10.1
    assert report["search"]["linear_steps"] == report["search"]["index"] + 1
    assert len(report["benchmarks"]) == 5
    streak = next(
        b for b in report["benchmarks"] if b["problem"] == "Longest sunny streak"
    )
    assert streak["worst_naive_ms"] > streak["worst_optimised_ms"]  # O(n²) vs O(n)
    assert len(report["sunnier_wait"]) == 21


def test_dsa_endpoint_unknown_city_is_404():
    app.dependency_overrides[get_session] = lambda: None
    try:
        assert (
            TestClient(app).get("/api/dsa/run", params={"city": "Atlantis"}).status_code
            == 404
        )
    finally:
        app.dependency_overrides.clear()
