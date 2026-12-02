"use client";

import { useEffect, useState } from "react";

import { fetchForecastMetrics, fetchNextForecast, type NextForecast } from "@/lib/forecast";

const PERFORMANCE_RATIO = 0.8; // typical real-world losses: heat, dust, wiring, inverter

// "2026-12-01" -> "Tue 1 Dec" (parsed as a calendar date, so no time-zone shift)
function prettyDay(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

export default function ForecastStrip() {
  const [items, setItems] = useState<NextForecast[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchForecastMetrics()
      .then((m) => Promise.allSettled(Object.keys(m.samples).map((c) => fetchNextForecast(c))))
      .then((results) => {
        if (cancelled) return;
        setItems(
          results
            .filter((r): r is PromiseFulfilledResult<NextForecast> => r.status === "fulfilled")
            .map((r) => r.value),
        );
      })
      .catch(() => {
        if (!cancelled) setItems([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (items === null) {
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="h-32 animate-pulse rounded-2xl bg-zinc-100 dark:bg-zinc-900" />
        ))}
      </div>
    );
  }
  if (items.length === 0) {
    return <p className="text-sm text-zinc-500">Live forecast is not available right now.</p>;
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {items.map((f) => (
          <div
            key={f.city}
            className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
          >
            <p className="text-sm text-zinc-500">{f.city}</p>
            <p className="mt-1 text-3xl font-bold">{f.irradiance_kwh_m2.toFixed(1)}</p>
            <p className="text-xs text-zinc-500">kWh/m² · {prettyDay(f.day)}</p>
            <div className="mt-3 h-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800">
              <div
                className="h-1.5 rounded-full bg-linear-to-r from-amber-400 to-orange-500"
                style={{ width: `${Math.min(100, (f.irradiance_kwh_m2 / 7) * 100)}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-zinc-500">
              ≈ {(f.irradiance_kwh_m2 * PERFORMANCE_RATIO).toFixed(1)} kWh per kW of panels
            </p>
          </div>
        ))}
      </div>
      <p className="text-xs text-zinc-500">
        Forecast for {prettyDay(items[0].day)}: the day after the latest weather data. The free weather archive runs
        about 1–2 days behind, so this date can be today or earlier.
      </p>
    </div>
  );
}
