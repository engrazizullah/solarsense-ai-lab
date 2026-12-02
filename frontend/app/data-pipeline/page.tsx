"use client";

import { useEffect, useState } from "react";

import { Card, ErrorBox, PageHeader, Segmented, Stat } from "@/components/ui";
import { type CitySummary, type WeatherDay, getDaily, getSummary } from "@/lib/weather";
import HowItsBuilt from "@/components/HowItsBuilt";

const RANGES = [30, 90, 365] as const;
type Range = (typeof RANGES)[number];

const STEPS = [
  { title: "Fetch", text: "Every morning a scheduled GitHub Actions job calls the Open-Meteo archive API for each city." },
  { title: "Convert", text: "Sunlight arrives in MJ/m² and is converted to kWh/m² (÷ 3.6)." },
  { title: "Upsert", text: "Rows are saved to PostgreSQL. One row per city per day, never duplicated." },
  { title: "Serve", text: "This page reads the stored data through the FastAPI backend." },
];

export default function DataPipelinePage() {
  const [cities, setCities] = useState<CitySummary[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [range, setRange] = useState<Range>(30);
  const [days, setDays] = useState<WeatherDay[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getSummary()
      .then((data) => {
        setCities(data);
        if (data.length > 0) setSelected(data[0].city);
      })
      .catch(() => setError("Could not load weather data right now."));
  }, []);

  useEffect(() => {
    if (!selected) return;
    let cancelled = false;
    getDaily(selected, range)
      .then((data) => {
        if (!cancelled) setDays(data);
      })
      .catch(() => {
        if (!cancelled) setError("Could not load this city right now.");
      });
    return () => {
      cancelled = true;
    };
  }, [selected, range]);

  const withValue = days.filter((d) => d.irradiance_kwh_m2 !== null);
  const values = withValue.map((d) => d.irradiance_kwh_m2 as number);
  const max = Math.max(1, ...values);
  const average = values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
  const sunniest = withValue.reduce<WeatherDay | null>(
    (best, d) => (!best || (d.irradiance_kwh_m2 ?? 0) > (best.irradiance_kwh_m2 ?? 0) ? d : best),
    null,
  );
  const cloudiest = withValue.reduce<WeatherDay | null>(
    (worst, d) => (!worst || (d.irradiance_kwh_m2 ?? 0) < (worst.irradiance_kwh_m2 ?? 0) ? d : worst),
    null,
  );

  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <PageHeader
        eyebrow="Weather Data"
        title="Daily sunlight across Pakistan"
        description="Real measurements for 5 cities, collected automatically every morning. Pick a city to explore its sunlight history."
      />

      {error && (
        <div className="mb-6">
          <ErrorBox>{error}</ErrorBox>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {cities.map((c) => (
          <button
            key={c.city}
            type="button"
            aria-pressed={selected === c.city}
            onClick={() => setSelected(c.city)}
            className={`rounded-2xl border bg-white p-4 text-left shadow-sm transition ${
              selected === c.city
                ? "border-amber-400 ring-2 ring-amber-200"
                : "border-zinc-200 hover:border-amber-300"
            }`}
          >
            <span className="block text-sm text-zinc-500">{c.city}</span>
            <span className="mt-1 block text-2xl font-bold tabular-nums">
              {c.avg_irradiance_kwh_m2?.toFixed(2) ?? "—"}
            </span>
            <span className="block text-xs text-zinc-500">avg kWh/m²/day · all {c.days.toLocaleString()} days</span>
          </button>
        ))}
      </div>

      {selected && days.length > 0 && (
        <Card className="mt-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold">{selected}</h2>
            <Segmented options={RANGES} value={range} onChange={setRange} format={(v) => `${v} days`} />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <Stat label={`Average · last ${range} days`} value={`${average?.toFixed(2) ?? "—"} kWh/m²`} />
            <Stat
              label="Sunniest day"
              value={`${sunniest?.irradiance_kwh_m2?.toFixed(2) ?? "—"} kWh/m²`}
              hint={sunniest?.day}
            />
            <Stat
              label="Cloudiest day"
              value={`${cloudiest?.irradiance_kwh_m2?.toFixed(2) ?? "—"} kWh/m²`}
              hint={cloudiest?.day}
            />
          </div>

          <div>
            <div
              className={`flex h-56 items-end ${days.length > 90 ? "gap-px" : "gap-1"}`}
              role="img"
              aria-label={`Daily sunlight for ${selected}`}
            >
              {days.map((d) => (
                <div
                  key={d.day}
                  title={`${d.day}: ${d.irradiance_kwh_m2 ?? "no data"} kWh/m²`}
                  className="flex-1 rounded-t bg-linear-to-t from-amber-400 to-orange-400 transition hover:from-orange-500 hover:to-orange-600"
                  style={{ height: `${((d.irradiance_kwh_m2 ?? 0) / max) * 100}%` }}
                />
              ))}
            </div>
            <p className="mt-2 flex justify-between text-xs text-zinc-500">
              <span>{days[0].day}</span>
              <span>Hover a bar for its value</span>
              <span>{days[days.length - 1].day}</span>
            </p>
          </div>
        </Card>
      )}

      <section className="mt-12 space-y-4">
        <h2 className="text-xl font-semibold">How this data gets here</h2>
        <div className="grid gap-4 sm:grid-cols-4">
          {STEPS.map((s, i) => (
            <div key={s.title} className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-zinc-200">
              <p className="text-sm font-bold text-amber-600">0{i + 1}</p>
              <p className="mt-2 font-semibold">{s.title}</p>
              <p className="mt-1 text-sm text-zinc-600">{s.text}</p>
            </div>
          ))}
        </div>
      </section>
      <HowItsBuilt id="weather" />
    </main>
  );
}
