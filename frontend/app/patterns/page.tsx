"use client";

import { useEffect, useState } from "react";

import { Card, ErrorBox, PageHeader, Segmented } from "@/components/ui";
import { type ClusterReport, type DayType, classifyDay, getClusterReport } from "@/lib/clusters";
import HowItsBuilt from "@/components/HowItsBuilt";

const COLORS = ["#f59e0b", "#3b82f6", "#10b981", "#8b5cf6", "#ef4444", "#64748b"];
const MONTHS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
const color = (cluster: number) => COLORS[cluster % COLORS.length];

function Scatter({ report }: { report: ClusterReport }) {
  const W = 520;
  const H = 320;
  const P = 16;
  const xs = report.points.map((p) => p.x);
  const ys = report.points.map((p) => p.y);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const sx = (x: number) => P + ((x - minX) / (maxX - minX || 1)) * (W - 2 * P);
  const sy = (y: number) => H - P - ((y - minY) / (maxY - minY || 1)) * (H - 2 * P);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Days plotted in 2D, coloured by day type">
      <rect x={0} y={0} width={W} height={H} rx={12} fill="#fafaf9" />
      {report.points.map((p, i) => (
        <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={3} fill={color(p.cluster)} fillOpacity={0.65}>
          <title>{`${p.city} · ${p.day}`}</title>
        </circle>
      ))}
    </svg>
  );
}

function KChart({ report }: { report: ClusterReport }) {
  const W = 520;
  const H = 180;
  const P = 28;
  const maxInertia = Math.max(...report.k_scores.map((s) => s.inertia));
  const maxSil = Math.max(...report.k_scores.map((s) => s.silhouette));
  const n = report.k_scores.length;
  const x = (i: number) => P + (i * (W - 2 * P)) / (n - 1);
  const barW = (W - 2 * P) / n / 2;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Elbow and silhouette scores for each k">
      {report.k_scores.map((s, i) => {
        const h = (s.silhouette / maxSil) * (H - 2 * P);
        const chosen = s.k === report.chosen_k;
        return (
          <g key={s.k}>
            <rect x={x(i) - barW / 2} y={H - P - h} width={barW} height={h} rx={3} fill={chosen ? "#f59e0b" : "#e4e4e7"} />
            <text x={x(i)} y={H - 8} fontSize={11} textAnchor="middle" fill={chosen ? "#b45309" : "#71717a"} fontWeight={chosen ? 700 : 400}>
              k={s.k}
            </text>
          </g>
        );
      })}
      <polyline
        fill="none"
        stroke="#18181b"
        strokeWidth={2}
        points={report.k_scores.map((s, i) => `${x(i)},${H - P - (s.inertia / maxInertia) * (H - 2 * P)}`).join(" ")}
      />
    </svg>
  );
}

function MonthlyBars({ report, city }: { report: ClusterReport; city: string }) {
  const months = report.monthly[city] ?? [];
  return (
    <div className="flex h-48 items-end gap-1.5">
      {months.map((m) => (
        <div key={m.month} className="flex h-full flex-1 flex-col items-center gap-1">
          <div className="flex w-full flex-1 flex-col-reverse overflow-hidden rounded-md">
            {Object.entries(m.shares).map(([c, pct]) => (
              <div
                key={c}
                style={{ height: `${pct}%`, background: color(Number(c)) }}
                title={`${report.clusters[Number(c)]?.label}: ${pct}%`}
              />
            ))}
          </div>
          <span className="text-xs text-zinc-500">{MONTHS[m.month - 1]}</span>
        </div>
      ))}
    </div>
  );
}

function Classifier() {
  const [values, setValues] = useState({ irradiance_kwh_m2: 3.2, temp_max_c: 24, temp_min_c: 12, precipitation_mm: 0 });
  const [result, setResult] = useState<DayType | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fields: { key: keyof typeof values; label: string; step: number }[] = [
    { key: "irradiance_kwh_m2", label: "Sunlight (kWh/m²)", step: 0.1 },
    { key: "temp_max_c", label: "Max temp (°C)", step: 1 },
    { key: "temp_min_c", label: "Min temp (°C)", step: 1 },
    { key: "precipitation_mm", label: "Rain (mm)", step: 1 },
  ];
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        classifyDay(values)
          .then(setResult)
          .catch((err: Error) => {
            setResult(null);
            setError(err.message);
          });
      }}
      className="space-y-4"
    >
      <div className="grid grid-cols-2 gap-3">
        {fields.map((f) => (
          <label key={f.key} className="space-y-1 text-sm">
            <span className="text-zinc-600">{f.label}</span>
            <input
              type="number"
              step={f.step}
              value={values[f.key]}
              onChange={(e) => setValues((v) => ({ ...v, [f.key]: Number(e.target.value) }))}
              className="w-full rounded-xl border border-zinc-300 px-3 py-2 outline-none focus:border-amber-500"
            />
          </label>
        ))}
      </div>
      <button type="submit" className="rounded-full bg-zinc-900 px-5 py-2 text-sm font-semibold text-white hover:bg-zinc-700">
        Which day type is this?
      </button>
      {result && (
        <p className="rounded-xl bg-amber-50 p-3 text-sm">
          <span className="text-lg">{result.emoji}</span> <strong>{result.label}</strong>, its nearest cluster centre.
        </p>
      )}
      {error && <ErrorBox>{error}</ErrorBox>}
    </form>
  );
}

export default function PatternsPage() {
  const [report, setReport] = useState<ClusterReport | null>(null);
  const [city, setCity] = useState("Lahore");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getClusterReport()
      .then(setReport)
      .catch(() => setError("Day-type analysis is not available right now."));
  }, []);

  const cities = report ? Object.keys(report.monthly).sort() : [];
  const best = report?.k_scores.find((s) => s.k === report.chosen_k);

  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <PageHeader
        eyebrow="Usage Patterns · Unsupervised ML"
        title="What kinds of solar days does Pakistan get?"
        description="Nobody labelled these days. K-Means grouped three years of daily weather by similarity, and each group was named from its centre."
      />
      {error && <ErrorBox>{error}</ErrorBox>}
      {!report && !error && <p className="text-zinc-500">Loading analysis…</p>}

      {report && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {report.clusters.map((c) => (
              <Card key={c.cluster} className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-3xl">{c.emoji}</span>
                  <span className="h-3 w-3 rounded-full" style={{ background: color(c.cluster) }} />
                </div>
                <h3 className="text-lg font-semibold">{c.label}</h3>
                <p className="text-3xl font-bold tabular-nums">
                  {c.share_pct}% <span className="text-sm font-medium text-zinc-500">of {report.n_days.toLocaleString()} days</span>
                </p>
                <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
                  <dt className="text-zinc-500">Sunlight</dt>
                  <dd className="text-right font-medium tabular-nums">{c.avg_irradiance} kWh/m²</dd>
                  <dt className="text-zinc-500">Max temp</dt>
                  <dd className="text-right font-medium tabular-nums">{c.avg_temp_max} °C</dd>
                  <dt className="text-zinc-500">Day–night range</dt>
                  <dd className="text-right font-medium tabular-nums">{c.avg_temp_range} °C</dd>
                  <dt className="text-zinc-500">Rain</dt>
                  <dd className="text-right font-medium tabular-nums">{c.avg_rain_mm} mm</dd>
                </dl>
                <p className="rounded-lg bg-zinc-50 p-2 text-xs text-zinc-600">
                  ≈ {(c.avg_irradiance * 0.8).toFixed(1)} kWh per kW of panels on a typical day of this type
                </p>
              </Card>
            ))}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="space-y-3">
              <h2 className="text-xl font-semibold">Every dot is a day</h2>
              <Scatter report={report} />
              <p className="text-sm text-zinc-500">
                PCA squeezes the 4 weather features into 2 dimensions for plotting and keeps {report.pca_explained_pct}% of the
                information. Colours are the K-Means clusters. Hover a dot to see the city and date.
              </p>
            </Card>
            <Card className="space-y-3">
              <h2 className="text-xl font-semibold">Choosing k (how many groups)</h2>
              <KChart report={report} />
              <p className="text-sm text-zinc-500">
                <strong>Line = elbow method</strong> (inertia: how spread out each group is, always falls as k grows).{" "}
                <strong>Bars = silhouette score</strong> (how well separated the groups are, higher is better). Chosen{" "}
                <strong>k = {report.chosen_k}</strong> with silhouette {best?.silhouette}, the best between 3 and 6 groups
                (2 is too coarse to be useful, more than 6 is hard to explain).
              </p>
            </Card>
          </div>

          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-semibold">Day types by month</h2>
              <Segmented options={cities} value={city} onChange={setCity} />
            </div>
            <MonthlyBars report={report} city={city} />
            <div className="flex flex-wrap gap-4 text-sm">
              {report.clusters.map((c) => (
                <span key={c.cluster} className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-full" style={{ background: color(c.cluster) }} />
                  {c.emoji} {c.label}
                </span>
              ))}
            </div>
            <p className="text-sm text-zinc-500">
              Useful for planning: months dominated by low-sun day types need more battery backup or grid support.
            </p>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="space-y-3">
              <h2 className="text-xl font-semibold">Classify a day</h2>
              <p className="text-sm text-zinc-500">Enter any day’s weather: the saved scaler and K-Means model assign the nearest day type.</p>
              <Classifier />
            </Card>
            <Card className="space-y-3 text-sm text-zinc-600">
              <h2 className="text-xl font-semibold text-zinc-900">How it works</h2>
              <ol className="list-decimal space-y-2 pl-5">
                <li>
                  <strong>Features per day:</strong> sunlight, max temperature, day–night range (a small range often means
                  fog, smog or cloud) and rain (log-scaled, because a few storms would dominate).
                </li>
                <li>
                  <strong>Scale:</strong> K-Means measures distance, so °C and mm must be on the same scale
                  (StandardScaler).
                </li>
                <li>
                  <strong>K-Means:</strong> place k centres, assign each day to the nearest, move centres to the mean, repeat
                  until stable.
                </li>
                <li>
                  <strong>Name:</strong> each centre is read in standard units (e.g. rain far above average → “Rainy”).
                </li>
              </ol>
            </Card>
          </div>
        </div>
      )}
      <HowItsBuilt id="patterns" />
    </main>
  );
}
