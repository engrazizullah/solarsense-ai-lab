"use client";

import { useEffect, useState } from "react";

import ForecastStrip from "@/components/ForecastStrip";
import { Card, ErrorBox, PageHeader } from "@/components/ui";
import { type ForecastMetrics, type SamplePoint, fetchForecastMetrics } from "@/lib/forecast";
import HowItsBuilt from "@/components/HowItsBuilt";

const W = 720;
const H = 260;
const PAD = 36;

const SERIES = [
  { key: "actual", label: "Actual", color: "#18181b", dash: undefined },
  { key: "predicted", label: "Predicted", color: "#f97316", dash: undefined },
  { key: "baseline", label: "Baseline (tomorrow = today)", color: "#a1a1aa", dash: "5 5" },
] as const;

const METRIC_HELP = [
  { name: "MAE", text: "Average size of the error, in kWh/m². Lower is better." },
  { name: "RMSE", text: "Like MAE, but big misses count extra. Lower is better." },
  { name: "R²", text: "How much of the day-to-day change the model explains. 1.0 is perfect." },
  { name: "Skill", text: "How much better than the simple rule “tomorrow = today”." },
];

function Chart({ points }: { points: SamplePoint[] }) {
  const max = Math.ceil(Math.max(1, ...points.flatMap((p) => [p.actual, p.predicted, p.baseline])));
  const x = (i: number) => PAD + (i * (W - 2 * PAD)) / Math.max(points.length - 1, 1);
  const y = (v: number) => H - PAD - (v / max) * (H - 2 * PAD);
  const line = (key: (typeof SERIES)[number]["key"]) => points.map((p, i) => `${x(i)},${y(p[key])}`).join(" ");
  const ticks = [0, max / 2, max];

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Actual vs predicted sunlight">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={PAD} y1={y(t)} x2={W - PAD} y2={y(t)} stroke="#e4e4e7" />
          <text x={PAD - 8} y={y(t) + 4} fontSize={11} fill="#71717a" textAnchor="end">
            {t.toFixed(1)}
          </text>
        </g>
      ))}
      {SERIES.map((s) => (
        <polyline
          key={s.key}
          fill="none"
          stroke={s.color}
          strokeWidth={s.key === "baseline" ? 1.5 : 2.25}
          strokeDasharray={s.dash}
          strokeLinejoin="round"
          points={line(s.key)}
        />
      ))}
      <text x={PAD} y={H - 10} fontSize={11} fill="#71717a">
        {points[0]?.day}
      </text>
      <text x={W - PAD} y={H - 10} fontSize={11} fill="#71717a" textAnchor="end">
        {points.at(-1)?.day}
      </text>
    </svg>
  );
}

export default function ForecastPage() {
  const [metrics, setMetrics] = useState<ForecastMetrics | null>(null);
  const [city, setCity] = useState("Lahore");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchForecastMetrics()
      .then((m) => {
        if (!cancelled) setMetrics(m);
      })
      .catch(() => {
        if (!cancelled) setError("Forecast details are not available right now.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const points = metrics?.samples[city] ?? [];
  const best = metrics?.results.find((r) => r.name === metrics.best_model);

  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <PageHeader
        eyebrow="Solar Forecast"
        title="How sunny will the next day be?"
        description="Next-day sunlight for 5 cities, from a machine-learning model trained on 3 years of real weather data."
      />

      <section className="space-y-4">
        <h2 className="text-xl font-semibold">Next day</h2>
        <ForecastStrip />
      </section>

      {error && (
        <div className="mt-8">
          <ErrorBox>{error}</ErrorBox>
        </div>
      )}

      {metrics && (
        <>
          <Card className="mt-10 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-semibold">Actual vs predicted · last 60 test days</h2>
              <div className="flex flex-wrap gap-2">
                {Object.keys(metrics.samples).map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={c === city}
                    onClick={() => setCity(c)}
                    className={`rounded-full px-3 py-1 text-sm transition ${
                      c === city
                        ? "bg-amber-500 font-medium text-white"
                        : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200"
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
            <Chart points={points} />
            <div className="flex flex-wrap gap-5 text-sm text-zinc-600">
              {SERIES.map((s) => (
                <span key={s.key} className="flex items-center gap-2">
                  <svg width="22" height="6" aria-hidden>
                    <line x1="0" y1="3" x2="22" y2="3" stroke={s.color} strokeWidth="2.5" strokeDasharray={s.dash} />
                  </svg>
                  {s.label}
                </span>
              ))}
            </div>
            <p className="text-sm text-zinc-500">
              The dashed baseline is always one day late. Sudden cloudy days are hard for any model that only looks
              at past sunlight; weather-forecast inputs are the next improvement.
            </p>
          </Card>

          <div className="mt-6 grid gap-6 lg:grid-cols-3">
            <Card className="overflow-x-auto p-0 lg:col-span-2">
              <div className="px-6 pt-6">
                <h2 className="text-xl font-semibold">Model comparison</h2>
                <p className="mt-1 text-sm text-zinc-500">
                  Trained {metrics.train_period[0]} → {metrics.train_period[1]} ({metrics.n_train.toLocaleString()}{" "}
                  rows) · tested on the next full year ({metrics.n_test.toLocaleString()} rows)
                </p>
              </div>
              <table className="mt-4 w-full text-left text-sm">
                <thead className="border-y border-zinc-200 text-xs uppercase tracking-wider text-zinc-500">
                  <tr>
                    <th className="px-6 py-3">Model</th>
                    <th className="px-3 py-3">MAE</th>
                    <th className="px-3 py-3">RMSE</th>
                    <th className="px-3 py-3">R²</th>
                    <th className="px-6 py-3">Skill</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {metrics.results.map((r) => {
                    const isBest = r.name === metrics.best_model;
                    return (
                      <tr key={r.name} className={isBest ? "bg-amber-50/70" : ""}>
                        <td className="px-6 py-3 font-medium">
                          {r.name}
                          {isBest && (
                            <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                              in use
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 tabular-nums">{r.mae.toFixed(3)}</td>
                        <td className="px-3 py-3 tabular-nums">{r.rmse.toFixed(3)}</td>
                        <td className="px-3 py-3 tabular-nums">{r.r2.toFixed(3)}</td>
                        <td
                          className={`px-6 py-3 font-semibold tabular-nums ${
                            r.skill_pct > 0 ? "text-emerald-600" : r.skill_pct < 0 ? "text-red-600" : "text-zinc-500"
                          }`}
                        >
                          {`${r.skill_pct > 0 ? "+" : ""}${r.skill_pct.toFixed(1)}%`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {best && (
                <p className="px-6 py-4 text-sm text-zinc-600">
                  The simpler model won: gradient boosting over-fitted two years of data, so{" "}
                  <strong>{best.name.toLowerCase()}</strong> is the one serving forecasts.
                </p>
              )}
            </Card>

            <Card className="space-y-4">
              <h2 className="text-xl font-semibold">Reading the numbers</h2>
              <dl className="space-y-3 text-sm">
                {METRIC_HELP.map((m) => (
                  <div key={m.name}>
                    <dt className="font-semibold">{m.name}</dt>
                    <dd className="text-zinc-600">{m.text}</dd>
                  </div>
                ))}
              </dl>
              <p className="rounded-xl bg-zinc-50 p-3 text-xs text-zinc-600">
                1 kWh/m² ≈ 1 peak sun hour. A 5 kW system on a 3.2 kWh/m² day makes roughly 5 × 3.2 × 0.8 ≈ 13 kWh.
              </p>
            </Card>
          </div>
        </>
      )}
      <HowItsBuilt id="forecast" />
    </main>
  );
}
