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
MODEL_PATH = ARTIFACT_DIR / "clusters_model.json"  # NumPy-only serving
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


def bundle_from_fitted(scaler: Any, kmeans: Any, names: list[tuple[str, str]]) -> dict:
    """Keep only the numbers needed to classify: no scikit-learn at serving time."""
    return {
        "features": FEATURES,
        "mean": scaler.mean_.tolist(),
        "scale": scaler.scale_.tolist(),
        "centers": kmeans.cluster_centers_.tolist(),
        "names": [list(n) for n in names],
    }


@lru_cache
def load_model() -> dict[str, Any]:
    data = json.loads(MODEL_PATH.read_text(encoding="utf-8"))
    if data["features"] != FEATURES:
        raise ValueError("Saved model was trained on different features.")
    return data


@lru_cache
def load_report() -> dict[str, Any]:
    return json.loads(REPORT_PATH.read_text(encoding="utf-8"))


def classify(
    bundle: dict[str, Any], irradiance: float, tmax: float, tmin: float, rain: float
) -> dict:
    """Which day type is this weather? Nearest K-Means centre after scaling."""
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
    # Same maths as StandardScaler + KMeans.predict, in plain NumPy:
    scaled = (row.to_numpy(dtype=float)[0] - np.asarray(bundle["mean"])) / np.asarray(
        bundle["scale"]
    )
    distances = ((np.asarray(bundle["centers"]) - scaled) ** 2).sum(axis=1)
    cluster = int(distances.argmin())  # nearest cluster centre
    label, emoji = bundle["names"][cluster]
    return {"cluster": cluster, "label": label, "emoji": emoji}
