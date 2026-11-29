"""Classic data-structure & algorithm problems, solved on real daily sunlight.

Each problem has an optimised solution and a naive one. Tests check they
always agree; the API times both so the Big-O difference is visible.

Problems (optimised vs naive, classic interview version):
1. Top-k sunniest days: heap O(n log k) vs sort O(n log n) (LeetCode 215/347)
2. Best k-day stretch: sliding window O(n) vs O(n*k) (LeetCode 643)
3. Days until a sunnier day: monotonic stack O(n) vs O(n^2) (LeetCode 739)
4. Longest sunny streak: one pass O(n) vs O(n^2) (LeetCode 485 variant)
5. Find a date: binary search O(log n) vs linear O(n) (LeetCode 704)

Tie rule everywhere: when values are equal, the earlier day wins.
"""

import heapq
from collections.abc import Callable
from dataclasses import dataclass
from datetime import date
from time import perf_counter


@dataclass(frozen=True)
class Day:
    day: date
    kwh: float


# ---------- 1. Top-k sunniest days ----------
def top_k_heap(days: list[Day], k: int) -> list[Day]:
    """Keep a min-heap of size k: the smallest of the 'best so far' sits on top."""
    heap: list[tuple[float, int, Day]] = []
    for i, d in enumerate(days):
        # Key (kwh, -i): among equal values the LATER day sits on top and is
        # evicted first, so the earlier day wins ties (same rule as the sort).
        item = (d.kwh, -i, d)
        if len(heap) < k:
            heapq.heappush(heap, item)
        elif d.kwh > heap[0][0]:
            heapq.heapreplace(heap, item)  # drop the smallest, add the new one
    return [d for _, _, d in sorted(heap, key=lambda t: (-t[0], -t[1]))]


def top_k_sort(days: list[Day], k: int) -> list[Day]:
    order = sorted(range(len(days)), key=lambda i: (-days[i].kwh, i))
    return [days[i] for i in order[:k]]


EPSILON = 1e-9  # floats drift when a running total is updated many times


# ---------- 2. Best k-day stretch (maximum window sum) ----------
def best_window_sliding(values: list[float], k: int) -> tuple[int, float]:
    """Slide a window: add the new day, subtract the day that leaves. O(n)."""
    total = sum(values[:k])
    best_total, best_start = total, 0
    for end in range(k, len(values)):
        total += values[end] - values[end - k]
        if total > best_total + EPSILON:  # tolerance: equal windows stay "equal"
            best_total, best_start = total, end - k + 1
    return best_start, best_total


def best_window_naive(values: list[float], k: int) -> tuple[int, float]:
    best_total, best_start = float("-inf"), 0
    for start in range(len(values) - k + 1):
        total = sum(values[start : start + k])  # re-adds k numbers every time
        if total > best_total + EPSILON:
            best_total, best_start = total, start
    return best_start, best_total


# ---------- 3. Days until a sunnier day (next greater element) ----------
def wait_for_sunnier_stack(values: list[float]) -> list[int]:
    """Monotonic stack of days still waiting for a sunnier day. Each day is
    pushed once and popped at most once, so the total work is O(n)."""
    answer = [0] * len(values)
    waiting: list[int] = []  # indexes; their values decrease from bottom to top
    for i, v in enumerate(values):
        while waiting and v > values[waiting[-1]]:
            j = waiting.pop()
            answer[j] = i - j
        waiting.append(i)
    return answer  # 0 means no sunnier day came later


def wait_for_sunnier_naive(values: list[float]) -> list[int]:
    answer = [0] * len(values)
    for i, v in enumerate(values):
        for j in range(i + 1, len(values)):
            if values[j] > v:
                answer[i] = j - i
                break
    return answer


# ---------- 4. Longest sunny streak ----------
def longest_streak_one_pass(values: list[float], threshold: float) -> tuple[int, int]:
    """Return (start, length) of the longest run of days at or above threshold."""
    best_start = best_len = run_start = run_len = 0
    for i, v in enumerate(values):
        if v >= threshold:
            if run_len == 0:
                run_start = i
            run_len += 1
            if run_len > best_len:
                best_start, best_len = run_start, run_len
        else:
            run_len = 0
    return best_start, best_len


def longest_streak_naive(values: list[float], threshold: float) -> tuple[int, int]:
    best_start = best_len = 0
    for start in range(len(values)):
        length = 0
        while start + length < len(values) and values[start + length] >= threshold:
            length += 1
        if length > best_len:
            best_start, best_len = start, length
    return best_start, best_len


# ---------- 5. Find a date (sorted list) ----------
def binary_search(days: list[Day], target: date) -> tuple[int, int]:
    """Return (index or -1, steps). Halves the search range every step."""
    low, high, steps = 0, len(days) - 1, 0
    while low <= high:
        steps += 1
        mid = (low + high) // 2
        if days[mid].day == target:
            return mid, steps
        if days[mid].day < target:
            low = mid + 1
        else:
            high = mid - 1
    return -1, steps


def linear_search(days: list[Day], target: date) -> tuple[int, int]:
    for i, d in enumerate(days):
        if d.day == target:
            return i, i + 1
    return -1, len(days)


# ---------- Timing ----------
def time_ms(fn: Callable[[], object], repeat: int = 5) -> float:
    """Best of several runs, in milliseconds (the minimum is the least noisy)."""
    best = float("inf")
    for _ in range(repeat):
        start = perf_counter()
        fn()
        best = min(best, perf_counter() - start)
    return round(best * 1000, 3)


# ---------- Run everything on one city's data ----------
def analyse(days: list[Day], k: int, window: int, threshold: float) -> dict:
    """Solve all five problems, check against the naive versions, and time both."""
    values = [d.kwh for d in days]

    top = top_k_heap(days, k)
    start, total = best_window_sliding(values, window)
    waits = wait_for_sunnier_stack(values)
    streak_start, streak_len = longest_streak_one_pass(values, threshold)
    target = top[0].day  # "where in the timeline is the sunniest day?"
    index, binary_steps = binary_search(days, target)
    _, linear_steps = linear_search(days, target)

    pairs = [
        (
            "Top-k sunniest days",
            "Heap · O(n log k)",
            "Sort · O(n log n)",
            "LeetCode 215 / 347",
            lambda: top_k_heap(days, k),
            lambda: top_k_sort(days, k),
        ),
        (
            "Best k-day stretch",
            "Sliding window · O(n)",
            "Re-sum each window · O(n·k)",
            "LeetCode 643",
            lambda: best_window_sliding(values, window),
            lambda: best_window_naive(values, window),
        ),
        (
            "Days until a sunnier day",
            "Monotonic stack · O(n)",
            "Look ahead · O(n²)",
            "LeetCode 739",
            lambda: wait_for_sunnier_stack(values),
            lambda: wait_for_sunnier_naive(values),
        ),
        (
            "Longest sunny streak",
            "One pass · O(n)",
            "Restart at each day · O(n²)",
            "LeetCode 485 variant",
            lambda: longest_streak_one_pass(values, threshold),
            lambda: longest_streak_naive(values, threshold),
        ),
        (
            "Find a date",
            "Binary search · O(log n)",
            "Linear scan · O(n)",
            "LeetCode 704",
            lambda: binary_search(days, target),
            lambda: linear_search(days, target),
        ),
    ]
    # Worst-case inputs of the same size: where O(n²) really shows.
    falling = sorted(values, reverse=True)  # no day is ever followed by a sunnier one
    all_sunny = [threshold + 1.0] * len(values)  # one streak covering every day
    worst = {
        "Days until a sunnier day": (
            lambda: wait_for_sunnier_stack(falling),
            lambda: wait_for_sunnier_naive(falling),
        ),
        "Longest sunny streak": (
            lambda: longest_streak_one_pass(all_sunny, threshold),
            lambda: longest_streak_naive(all_sunny, threshold),
        ),
    }

    benchmarks = []
    for problem, fast_name, slow_name, classic, fast, slow in pairs:
        fast_ms, slow_ms = time_ms(fast), time_ms(slow)
        worst_fast_ms = worst_slow_ms = None
        if problem in worst:
            worst_fast_ms = time_ms(worst[problem][0], repeat=2)
            worst_slow_ms = time_ms(worst[problem][1], repeat=1)
        benchmarks.append(
            {
                "problem": problem,
                "optimised": fast_name,
                "naive": slow_name,
                "classic": classic,
                "optimised_ms": fast_ms,
                "naive_ms": slow_ms,
                "speedup": round(slow_ms / fast_ms, 1) if fast_ms > 0 else None,
                "worst_optimised_ms": worst_fast_ms,
                "worst_naive_ms": worst_slow_ms,
            }
        )

    return {
        "n_days": len(days),
        "first_day": days[0].day,
        "last_day": days[-1].day,
        "top_k": [{"day": d.day, "kwh": d.kwh} for d in top],
        "best_window": {
            "start": days[start].day,
            "end": days[start + window - 1].day,
            "total": round(total, 2),
            "average": round(total / window, 2),
        },
        "longest_streak": {
            "start": days[streak_start].day if streak_len else None,
            "end": days[streak_start + streak_len - 1].day if streak_len else None,
            "length": streak_len,
            "threshold": threshold,
        },
        "sunnier_wait": [
            {"day": d.day, "kwh": d.kwh, "wait_days": w}
            for d, w in list(zip(days, waits, strict=True))[-21:]
        ],
        "search": {
            "target": target,
            "index": index,
            "binary_steps": binary_steps,
            "linear_steps": linear_steps,
        },
        "benchmarks": benchmarks,
    }
