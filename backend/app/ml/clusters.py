"""Day-type clustering (unsupervised): group days by weather, then name the groups.

Shared by the training script and the API so features are built the same way.
"""

import json
from functools import lru_cache
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

ARTIFACT_DIR = Path(__file__).parent / "artifacts"
MODEL_PATH = ARTIFACT_DIR / "clusters.joblib"
REPORT_PATH = ARTIFACT_DIR / "clusters_report.json"

FEATURES = ["irradiance_kwh_m2", "temp_max_c", "temp_range_c", "rain_log"]
FEATURE_LABELS = {
    "irradiance_kwh_m2": "Sunlight",
    "temp_max_c": "Max temperature",
    "temp_range_c": "Day–night range",
    "rain_log": "Rain (log)",
}


def make_features(df: pd.DataFrame) -> pd.DataFrame:
    """Daily weather → model inputs. Rows with missing values are dropped."""
    out = df.copy()
    out["temp_range_c"] = (
        out["temp_max_c"] - out["temp_min_c"]
    )  # small range: fog, smog, cloud
    out["rain_log"] = np.log1p(
        out["precipitation_mm"].clip(lower=0)
    )  # rain is very skewed
    return out.dropna(subset=FEATURES)


def name_cluster(z: dict[str, float]) -> tuple[str, str]:
    """Name a cluster from its centre in standardised units (0 = average day)."""
    if z["rain_log"] > 1.0:
        return "Rainy days", "🌧"
    if z["irradiance_kwh_m2"] >= 0.5 and z["temp_max_c"] >= 0.5:
        return "Hot sunny days", "☀️"
    if z["irradiance_kwh_m2"] >= 0:
        return "Clear mild days", "🌤"
    if z["temp_range_c"] < -0.5:
        return "Hazy or foggy days", "🌫"
    if z["temp_max_c"] < 0:
        return "Cool low-sun days", "🌥"
    return "Cloudy days", "☁️"


def unique_names(names: list[tuple[str, str]]) -> list[tuple[str, str]]:
    """Two clusters can get the same name: number the repeats."""
    seen: dict[str, int] = {}
    result = []
    for label, emoji in names:
        seen[label] = seen.get(label, 0) + 1
        result.append(
            (label if seen[label] == 1 else f"{label} ({seen[label]})", emoji)
        )
    return result


@lru_cache
def load_model() -> dict[str, Any]:
    import joblib

    return joblib.load(MODEL_PATH)


@lru_cache
def load_report() -> dict[str, Any]:
    return json.loads(REPORT_PATH.read_text(encoding="utf-8"))


def classify(
    bundle: dict[str, Any], irradiance: float, tmax: float, tmin: float, rain: float
) -> dict:
    """Which day type is this weather? Uses the saved scaler + K-Means."""
    row = make_features(
        pd.DataFrame(
            [
                {
                    "irradiance_kwh_m2": irradiance,
                    "temp_max_c": tmax,
                    "temp_min_c": tmin,
                    "precipitation_mm": rain,
                }
            ]
        )
    )[FEATURES]
    scaled = bundle["scaler"].transform(row)
    cluster = int(bundle["kmeans"].predict(scaled)[0])
    label, emoji = bundle["names"][cluster]
    return {"cluster": cluster, "label": label, "emoji": emoji}
