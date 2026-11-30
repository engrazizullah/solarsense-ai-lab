"use client";

import { useEffect, useState } from "react";

import { Card, ErrorBox, PageHeader, Segmented } from "@/components/ui";
import { type DsaReport, runDsa } from "@/lib/dsa";
import HowItsBuilt from "@/components/HowItsBuilt";

const CITIES = ["Islamabad", "Karachi", "Lahore", "Multan", "Rahim Yar Khan"] as const;
type City = (typeof CITIES)[number];

function Slider(props: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (v: number) => void;
}) {
  return (
    <label htmlFor={props.id} className="block space-y-1">
      <span className="flex justify-between text-sm">
        <span className="text-zinc-600">{props.label}</span>
        <span className="font-semibold text-amber-700">
          {props.value}
          {props.unit}
        </span>
      </span>
      <input
        id={props.id}
        type="range"
        min={props.min}
        max={props.max}
        step={props.step ?? 1}
        value={props.value}
        onChange={(e) => props.onChange(Number(e.target.value))}
        className="w-full accent-amber-500"
      />
    </label>
  );
}

function ProblemCard({ n, title, tag, children }: { n: number; title: string; tag: string; children: React.ReactNode }) {
  return (
    <Card className="space-y-3">
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-semibold">
          <span className="mr-2 text-amber-600">{n}.</span>
          {title}
        </h3>
        <span className="shrink-0 rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-600">{tag}</span>
      </div>
      {children}
    </Card>
  );
}

export default function DsaPage() {
  const [city, setCity] = useState<City>("Lahore");
  const [k, setK] = useState(5);
  const [windowSize, setWindowSize] = useState(7);
  const [threshold, setThreshold] = useState(5);
  const [report, setReport] = useState<DsaReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    // Debounce: wait until the slider stops moving before calling the API.
    const timer = setTimeout(() => {
      runDsa(city, k, windowSize, threshold)
        .then((r) => {
          if (!cancelled) {
            setReport(r);
            setError(null);
          }
        })
        .catch(() => {
          if (!cancelled) setError("Could not run the algorithms right now.");
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [city, k, windowSize, threshold]);

  const maxTop = report ? Math.max(...report.top_k.map((d) => d.kwh)) : 1;

  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <PageHeader
        eyebrow="DSA Engine"
        title="Classic algorithms on real sunlight data"
        description="Five interview problems (heap, sliding window, monotonic stack, one-pass scan, binary search) solved on three years of daily sunlight, each timed against a naive solution."
      />

      <Card className="grid gap-6 md:grid-cols-4">
        <div className="space-y-2 md:col-span-4">
          <p className="text-sm text-zinc-600">City</p>
          <Segmented options={CITIES} value={city} onChange={setCity} />
        </div>
        <Slider id="k" label="Top k days" value={k} min={1} max={20} onChange={setK} />
        <Slider id="w" label="Window size" value={windowSize} min={2} max={30} unit=" days" onChange={setWindowSize} />
        <Slider
          id="t"
          label="Sunny threshold"
          value={threshold}
          min={3}
          max={7}
          step={0.5}
          unit=" kWh/m²"
          onChange={setThreshold}
        />
        <p className="self-end text-sm text-zinc-500">
          {report ? `${report.n_days.toLocaleString()} days · ${report.first_day} → ${report.last_day}` : "Loading…"}
        </p>
      </Card>

      {error && (
        <div className="mt-6">
          <ErrorBox>{error}</ErrorBox>
        </div>
      )}

      {report && (
        <>
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <ProblemCard n={1} title={`Top ${k} sunniest days`} tag="Heap">
              <ol className="space-y-2">
                {report.top_k.map((d, i) => (
                  <li key={d.day} className="flex items-center gap-3 text-sm">
                    <span className="w-5 text-zinc-400">{i + 1}</span>
                    <span className="w-24 tabular-nums">{d.day}</span>
                    <span className="h-2 flex-1 rounded-full bg-zinc-100">
                      <span
                        className="block h-2 rounded-full bg-linear-to-r from-amber-400 to-orange-500"
                        style={{ width: `${(d.kwh / maxTop) * 100}%` }}
                      />
                    </span>
                    <span className="w-12 text-right font-semibold tabular-nums">{d.kwh.toFixed(2)}</span>
                  </li>
                ))}
              </ol>
            </ProblemCard>

            <ProblemCard n={2} title={`Best ${windowSize}-day stretch`} tag="Sliding window">
              <p className="text-3xl font-bold tabular-nums">
                {report.best_window.average} <span className="text-base font-medium text-zinc-500">kWh/m² per day</span>
              </p>
              <p className="text-sm text-zinc-600">
                {report.best_window.start} → {report.best_window.end} · total {report.best_window.total} kWh/m²
              </p>
              <p className="text-xs text-zinc-500">
                Add the new day, subtract the day leaving: each step costs O(1) instead of re-adding {windowSize} days.
              </p>
            </ProblemCard>

            <ProblemCard n={3} title="Days until a sunnier day (last 3 weeks)" tag="Monotonic stack">
              <div className="flex items-end gap-1">
                {report.sunnier_wait.map((d) => (
                  <div key={d.day} className="flex flex-1 flex-col items-center gap-1" title={`${d.day}: ${d.kwh} kWh/m²`}>
                    <span className="text-[10px] font-semibold text-zinc-600">{d.wait_days || "–"}</span>
                    <span className="w-full rounded-t bg-amber-300" style={{ height: `${d.kwh * 10}px` }} />
                  </div>
                ))}
              </div>
              <p className="text-xs text-zinc-500">
                Number above each bar = days until a sunnier day. “–” means none yet. Each day enters and leaves the
                stack once, so the whole pass is O(n).
              </p>
            </ProblemCard>

            <ProblemCard n={4} title={`Longest streak ≥ ${threshold} kWh/m²`} tag="One pass">
              <p className="text-3xl font-bold tabular-nums">
                {report.longest_streak.length} <span className="text-base font-medium text-zinc-500">days in a row</span>
              </p>
              <p className="text-sm text-zinc-600">
                {report.longest_streak.length
                  ? `${report.longest_streak.start} → ${report.longest_streak.end}`
                  : "No day reached this threshold."}
              </p>
            </ProblemCard>

            <ProblemCard n={5} title={`Find ${report.search.target} in ${report.n_days.toLocaleString()} days`} tag="Binary search">
              <div className="grid grid-cols-2 gap-3 text-center">
                <div className="rounded-xl bg-emerald-50 p-4">
                  <p className="text-3xl font-bold text-emerald-700">{report.search.binary_steps}</p>
                  <p className="text-xs text-emerald-800">steps · binary search</p>
                </div>
                <div className="rounded-xl bg-red-50 p-4">
                  <p className="text-3xl font-bold text-red-700">{report.search.linear_steps}</p>
                  <p className="text-xs text-red-800">steps · linear scan</p>
                </div>
              </div>
              <p className="text-xs text-zinc-500">Halving a sorted list: log₂({report.n_days}) ≈ {Math.ceil(Math.log2(report.n_days))} steps at most.</p>
            </ProblemCard>
          </div>

          <Card className="mt-6 overflow-x-auto p-0">
            <div className="px-6 pt-6">
              <h2 className="text-xl font-semibold">Benchmarks: optimised vs naive</h2>
              <p className="mt-1 text-sm text-zinc-500">Best of several runs, measured on the server for this request.</p>
            </div>
            <table className="mt-4 w-full text-left text-sm">
              <thead className="border-y border-zinc-200 text-xs uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="px-6 py-3">Problem</th>
                  <th className="px-3 py-3">Optimised</th>
                  <th className="px-3 py-3">Naive</th>
                  <th className="px-3 py-3 text-right">Real data</th>
                  <th className="px-6 py-3 text-right">Worst-case input</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {report.benchmarks.map((b) => (
                  <tr key={b.problem}>
                    <td className="px-6 py-3">
                      <span className="font-medium">{b.problem}</span>
                      <span className="block text-xs text-zinc-500">{b.classic}</span>
                    </td>
                    <td className="px-3 py-3 text-emerald-700">{b.optimised}</td>
                    <td className="px-3 py-3 text-zinc-500">{b.naive}</td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      {b.optimised_ms} vs {b.naive_ms} ms
                      {b.speedup && <span className="block text-xs text-zinc-500">{b.speedup}× faster</span>}
                    </td>
                    <td className="px-6 py-3 text-right tabular-nums">
                      {b.worst_naive_ms !== null && b.worst_optimised_ms ? (
                        <>
                          {b.worst_optimised_ms} vs {b.worst_naive_ms} ms
                          <span className="block text-xs font-semibold text-emerald-700">
                            {Math.round(b.worst_naive_ms / b.worst_optimised_ms)}× faster
                          </span>
                        </>
                      ) : (
                        <span className="text-zinc-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="px-6 py-4 text-sm text-zinc-600">
              <strong>Why is naive only a little slower on real data?</strong> Big-O describes the worst case. Real
              sunlight usually brightens again within a few days, so the naive look-ahead stops early. On a worst-case
              input (sunlight falling every day, or one endless sunny streak), O(n²) really shows.
            </p>
          </Card>
        </>
      )}
      <HowItsBuilt id="dsa" />
    </main>
  );
}
