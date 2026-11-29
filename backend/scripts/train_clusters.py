"""Discover day types with K-Means and save a report for the Usage Patterns tab.

Run from backend/:  uv run python -m scripts.train_clusters
"""

import json
from datetime import UTC, datetime

import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.decomposition import PCA
from sklearn.metrics import silhouette_score
from sklearn.preprocessing import StandardScaler
from sqlalchemy import select

from app.db.session import get_engine
from app.ml.clusters import (
    ARTIFACT_DIR,
    FEATURE_LABELS,
    FEATURES,
    MODEL_PATH,
    REPORT_PATH,
    bundle_from_fitted,
    make_features,
    name_cluster,
    unique_names,
)
from app.models.weather import WeatherDaily

K_RANGE = range(2, 9)
CHOOSE_FROM = range(3, 7)  # 2 groups are too coarse to be useful; >6 is hard to explain
SEED = 42


def load_data() -> pd.DataFrame:
    stmt = select(
        WeatherDaily.city,
        WeatherDaily.day,
        WeatherDaily.irradiance_kwh_m2,
        WeatherDaily.temp_max_c,
        WeatherDaily.temp_min_c,
        WeatherDaily.precipitation_mm,
    )
    with get_engine().connect() as connection:
        return pd.read_sql(stmt, connection)


def build_report(data: pd.DataFrame) -> tuple[dict, dict]:
    data = make_features(data).reset_index(drop=True)
    scaler = (
        StandardScaler()
    )  # K-Means uses distances: every feature must be on one scale
    X = scaler.fit_transform(data[FEATURES])

    sample = np.random.default_rng(SEED).choice(
        len(X), size=min(len(X), 3000), replace=False
    )
    k_scores = []
    for k in K_RANGE:
        model = KMeans(n_clusters=k, n_init=10, random_state=SEED).fit(X)
        k_scores.append(
            {
                "k": k,
                "inertia": round(float(model.inertia_), 1),  # elbow method
                "silhouette": round(
                    float(silhouette_score(X[sample], model.labels_[sample])), 3
                ),
            }
        )
    best_k = max(
        (s for s in k_scores if s["k"] in CHOOSE_FROM), key=lambda s: s["silhouette"]
    )["k"]

    kmeans = KMeans(n_clusters=best_k, n_init=10, random_state=SEED).fit(X)
    data["cluster"] = kmeans.labels_
    names = unique_names(
        [
            name_cluster(dict(zip(FEATURES, centre, strict=True)))
            for centre in kmeans.cluster_centers_
        ]
    )

    clusters = []
    for c in range(best_k):
        part = data[data["cluster"] == c]
        clusters.append(
            {
                "cluster": c,
                "label": names[c][0],
                "emoji": names[c][1],
                "days": len(part),
                "share_pct": round(100 * len(part) / len(data), 1),
                "avg_irradiance": round(float(part["irradiance_kwh_m2"].mean()), 2),
                "avg_temp_max": round(float(part["temp_max_c"].mean()), 1),
                "avg_temp_range": round(float(part["temp_range_c"].mean()), 1),
                "avg_rain_mm": round(float(part["precipitation_mm"].mean()), 1),
                "centre_z": {
                    f: round(float(v), 2)
                    for f, v in zip(FEATURES, kmeans.cluster_centers_[c], strict=True)
                },
            }
        )

    pca = PCA(n_components=2, random_state=SEED)
    points_2d = pca.fit_transform(X)
    plot_rows = np.random.default_rng(SEED).choice(
        len(data), size=min(len(data), 900), replace=False
    )
    points = [
        {
            "x": round(float(points_2d[i, 0]), 3),
            "y": round(float(points_2d[i, 1]), 3),
            "cluster": int(data.at[i, "cluster"]),
            "city": data.at[i, "city"],
            "day": str(data.at[i, "day"]),
        }
        for i in plot_rows
    ]

    data["month"] = pd.to_datetime(data["day"]).dt.month
    monthly: dict[str, list[dict]] = {}
    for city, part in data.groupby("city"):
        shares = (
            part.groupby("month")["cluster"]
            .value_counts(normalize=True)
            .unstack(fill_value=0)
        )
        monthly[city] = [
            {
                "month": int(m),
                "shares": {
                    str(c): round(float(shares.at[m, c]) * 100, 1)
                    for c in shares.columns
                },
            }
            for m in shares.index
        ]

    report = {
        "trained_at": datetime.now(UTC).isoformat(timespec="seconds"),
        "n_days": len(data),
        "features": [{"key": f, "label": FEATURE_LABELS[f]} for f in FEATURES],
        "k_scores": k_scores,
        "chosen_k": best_k,
        "clusters": clusters,
        "pca_explained_pct": round(float(pca.explained_variance_ratio_.sum()) * 100, 1),
        "points": points,
        "monthly": monthly,
    }
    bundle = bundle_from_fitted(scaler, kmeans, names)
    return report, bundle


def main() -> None:
    report, bundle = build_report(load_data())
    ARTIFACT_DIR.mkdir(exist_ok=True)
    MODEL_PATH.write_text(json.dumps(bundle, indent=2), encoding="utf-8")
    REPORT_PATH.write_text(json.dumps(report, indent=2), encoding="utf-8")

    print(f"{report['n_days']} days, features: {', '.join(FEATURES)}")
    print("k  inertia    silhouette")
    for s in report["k_scores"]:
        mark = "  <- chosen" if s["k"] == report["chosen_k"] else ""
        print(f"{s['k']}  {s['inertia']:>9}  {s['silhouette']:.3f}{mark}")
    print()
    for c in report["clusters"]:
        name = f"{c['emoji']} {c['label']}"
        stats = f"sun {c['avg_irradiance']}  tmax {c['avg_temp_max']}"
        extra = f"range {c['avg_temp_range']}  rain {c['avg_rain_mm']} mm"
        print(f"{name:26} {c['share_pct']:5}%  {stats}  {extra}")
    print(f"\nPCA 2D keeps {report['pca_explained_pct']}% of the variance")


if __name__ == "__main__":
    main()
