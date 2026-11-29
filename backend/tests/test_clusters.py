"""Clustering tests on small synthetic data (no database, no saved artifacts)."""

from datetime import date, timedelta

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from app.api.routes import clusters as route
from app.main import app
from app.ml.clusters import (
    FEATURES,
    classify,
    make_features,
    name_cluster,
    unique_names,
)
from scripts.train_clusters import build_report


def synthetic_days(n_per_type: int = 120, seed: int = 0) -> pd.DataFrame:
    """Three obvious day types: hot sunny, rainy, cool hazy."""
    rng = np.random.default_rng(seed)
    rows = []
    types = [
        (6.5, 38, 24, 0.0),
        (3.0, 31, 26, 25.0),
        (2.8, 17, 13, 0.0),
    ]  # sun, tmax, tmin, rain
    for t, (sun, tmax, tmin, rain) in enumerate(types):
        for i in range(n_per_type):
            rows.append(
                {
                    "city": ["Lahore", "Karachi"][i % 2],
                    "day": date(2024, 1, 1) + timedelta(days=t * n_per_type + i),
                    "irradiance_kwh_m2": sun + rng.normal(0, 0.3),
                    "temp_max_c": tmax + rng.normal(0, 1),
                    "temp_min_c": tmin + rng.normal(0, 1),
                    "precipitation_mm": max(0.0, rain + rng.normal(0, 2))
                    if rain
                    else 0.0,
                }
            )
    return pd.DataFrame(rows)


def test_make_features_adds_range_and_log_rain():
    df = make_features(
        pd.DataFrame(
            [
                {
                    "irradiance_kwh_m2": 5,
                    "temp_max_c": 30,
                    "temp_min_c": 20,
                    "precipitation_mm": 0,
                }
            ]
        )
    )
    assert df.at[0, "temp_range_c"] == 10
    assert df.at[0, "rain_log"] == 0  # log1p(0) = 0


@pytest.mark.parametrize(
    "z, expected",
    [
        (
            {"irradiance_kwh_m2": 0, "temp_max_c": 0, "temp_range_c": 0, "rain_log": 2},
            "Rainy days",
        ),
        (
            {"irradiance_kwh_m2": 1, "temp_max_c": 1, "temp_range_c": 0, "rain_log": 0},
            "Hot sunny days",
        ),
        (
            {
                "irradiance_kwh_m2": -1,
                "temp_max_c": -1,
                "temp_range_c": -1,
                "rain_log": 0,
            },
            "Hazy or foggy days",
        ),
    ],
)
def test_cluster_names_follow_centre(z, expected):
    assert name_cluster(z)[0] == expected


def test_repeated_names_are_numbered():
    assert unique_names([("Clear", "a"), ("Clear", "b")]) == [
        ("Clear", "a"),
        ("Clear (2)", "b"),
    ]


def test_finds_the_three_planted_day_types():
    report, bundle = build_report(synthetic_days())
    assert report["chosen_k"] == 3
    assert {c["label"] for c in report["clusters"]} >= {"Rainy days", "Hot sunny days"}
    assert sum(c["days"] for c in report["clusters"]) == report["n_days"]
    hot = classify(bundle, irradiance=6.6, tmax=39, tmin=25, rain=0)
    assert hot["label"] == "Hot sunny days"


def test_classify_endpoint_and_validation(monkeypatch):
    _, bundle = build_report(synthetic_days())
    monkeypatch.setattr(route, "load_model", lambda: bundle)
    client = TestClient(app)
    ok = client.post(
        "/api/clusters/classify",
        json={
            "irradiance_kwh_m2": 3.0,
            "temp_max_c": 31,
            "temp_min_c": 26,
            "precipitation_mm": 30,
        },
    )
    assert ok.status_code == 200
    assert ok.json()["label"] == "Rainy days"
    bad = client.post(
        "/api/clusters/classify",
        json={
            "irradiance_kwh_m2": 3.0,
            "temp_max_c": 20,
            "temp_min_c": 25,
            "precipitation_mm": 0,
        },
    )
    assert bad.status_code == 422


def test_features_list_is_stable():
    assert FEATURES == ["irradiance_kwh_m2", "temp_max_c", "temp_range_c", "rain_log"]


def test_numpy_classify_matches_scikit_learn_kmeans():
    from sklearn.cluster import KMeans
    from sklearn.preprocessing import StandardScaler

    from app.ml.clusters import bundle_from_fitted

    data = make_features(synthetic_days())
    scaler = StandardScaler().fit(data[FEATURES])
    kmeans = KMeans(n_clusters=3, n_init=10, random_state=0).fit(
        scaler.transform(data[FEATURES])
    )
    bundle = bundle_from_fitted(scaler, kmeans, [("a", "1"), ("b", "2"), ("c", "3")])
    for _, row in data.sample(60, random_state=0).iterrows():
        expected = int(kmeans.predict(scaler.transform(row[FEATURES].to_frame().T))[0])
        got = classify(
            bundle,
            row["irradiance_kwh_m2"],
            row["temp_max_c"],
            row["temp_min_c"],
            row["precipitation_mm"],
        )
        assert got["cluster"] == expected
