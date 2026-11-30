"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { Card, ErrorBox, PageHeader, Segmented } from "@/components/ui";
import type { Chemistry } from "@/lib/battery";
import { type Appliance, type City, planSolar, type Season, type SeasonLoad, type SolarPlanResult } from "@/lib/solar";
import HowItsBuilt from "@/components/HowItsBuilt";

type Row = Appliance & { id: number };

const CITIES: City[] = ["Lahore", "Karachi", "Islamabad", "Multan", "Rahim Yar Khan"];

const SEASONS: { id: Season; label: string }[] = [
  { id: "all_year", label: "All year" },
  { id: "summer", label: "☀️ Summer" },
  { id: "winter", label: "❄️ Winter" },
];

// Typical running watts and daily hours for a Pakistani home (all editable).
// "daytime" = runs inside the solar window, so the panels must carry it at noon.
const PRESETS: (Appliance & { icon: string })[] = [
  { icon: "💡", name: "LED bulb", watts: 12, quantity: 8, hours_per_day: 6, season: "all_year", daytime: false, backup: true },
  { icon: "🌀", name: "Ceiling fan", watts: 80, quantity: 4, hours_per_day: 10, season: "summer", daytime: true, backup: true },
  { icon: "🌀", name: "DC inverter fan", watts: 35, quantity: 1, hours_per_day: 10, season: "summer", daytime: true, backup: true },
  { icon: "🧊", name: "Refrigerator", watts: 150, quantity: 1, hours_per_day: 12, season: "all_year", daytime: true, backup: true },
  { icon: "📺", name: "LED TV", watts: 100, quantity: 1, hours_per_day: 5, season: "all_year", daytime: false, backup: true },
  { icon: "📶", name: "Wi-Fi router", watts: 15, quantity: 1, hours_per_day: 24, season: "all_year", daytime: true, backup: true },
  { icon: "💻", name: "Laptop", watts: 65, quantity: 1, hours_per_day: 6, season: "all_year", daytime: true, backup: true },
  { icon: "❄️", name: "Inverter AC (1.5 ton)", watts: 1200, quantity: 1, hours_per_day: 8, season: "summer", daytime: true, backup: false },
  { icon: "🚰", name: "Water pump (1 HP)", watts: 750, quantity: 1, hours_per_day: 1, season: "all_year", daytime: true, backup: false },
  { icon: "🧺", name: "Washing machine", watts: 500, quantity: 1, hours_per_day: 1, season: "all_year", daytime: true, backup: false },
  { icon: "👕", name: "Iron", watts: 1000, quantity: 1, hours_per_day: 0.5, season: "all_year", daytime: true, backup: false },
  { icon: "🍲", name: "Microwave", watts: 1200, quantity: 1, hours_per_day: 0.3, season: "all_year", daytime: false, backup: false },
  { icon: "🚿", name: "Electric geyser", watts: 2000, quantity: 1, hours_per_day: 1, season: "winter", daytime: false, backup: false },
  { icon: "🔥", name: "Room heater", watts: 1000, quantity: 1, hours_per_day: 3, season: "winter", daytime: false, backup: false },
];

const STARTER = [
  "LED bulb",
  "Ceiling fan",
  "Refrigerator",
  "LED TV",
  "Wi-Fi router",
  "Inverter AC (1.5 ton)",
  "Water pump (1 HP)",
];

const CHEMISTRIES: { id: Chemistry; label: string }[] = [
  { id: "lifepo4", label: "Lithium" },
  { id: "lead_acid", label: "Lead-acid" },
  { id: "sodium_ion", label: "Sodium-ion" },
];
const VOLTAGES = [24, 48] as const;
type Voltage = (typeof VOLTAGES)[number];
const PANEL_CHOICES = [550, 585, 620];

const inputClass =
  "w-full rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-sm tabular-nums focus:border-amber-500 focus:outline-none";

// Copy only the fields the API expects (drops the icon and the row id).
function toAppliance(a: Appliance): Appliance {
  return {
    name: a.name,
    watts: a.watts,
    quantity: a.quantity,
    hours_per_day: a.hours_per_day,
    season: a.season,
    daytime: a.daytime,
    backup: a.backup,
  };
}

function SeasonCard({ s, design }: { s: SeasonLoad; design: boolean }) {
  const summer = s.season === "summer";
  return (
    <Card className={`space-y-3 ${design ? "ring-2 ring-amber-400" : ""}`}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold">
          {summer ? "☀️ Summer" : "❄️ Winter"} <span className="font-normal text-zinc-500">· {s.months}</span>
        </h3>
        {design && (
          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800">Sized for this</span>
        )}
      </div>
      <p className="text-sm text-zinc-600">
        Solar window {s.solar_window} · real sunlight {s.sun_hours} kWh/m² a day
      </p>
      <div className="grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-xl bg-zinc-50 p-3">
          <p className="text-xs text-zinc-500">Your use</p>
          <p className="font-semibold tabular-nums">
            {s.daily_kwh} kWh/day · {s.monthly_kwh.toLocaleString()} units/mo
          </p>
        </div>
        <div className="rounded-xl bg-zinc-50 p-3">
          <p className="text-xs text-zinc-500">System makes</p>
          <p className="font-semibold tabular-nums">
            {s.units_per_month.toLocaleString()} units/mo
            {s.coverage_pct !== null && <> · {Math.round(s.coverage_pct)}%</>}
          </p>
        </div>
      </div>
      <p className="text-xs text-zinc-500">
        Daytime load at noon {(s.daytime_load_w / 1000).toFixed(2)} kW · {s.daytime_kwh} kWh used straight from the
        panels inside the window
      </p>
    </Card>
  );
}

export default function SolarPlannerPage() {
  const nextId = useRef(STARTER.length);
  const [rows, setRows] = useState<Row[]>(() =>
    STARTER.map((name, i) => ({ ...toAppliance(PRESETS.find((p) => p.name === name)!), id: i })),
  );
  const [city, setCity] = useState<City>("Lahore");
  const [panelWatts, setPanelWatts] = useState(585);
  const [backupHours, setBackupHours] = useState(4);
  const [voltage, setVoltage] = useState<Voltage>(48);
  const [chemistry, setChemistry] = useState<Chemistry>("lifepo4");
  const [plan, setPlan] = useState<SolarPlanResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const totalWh = rows.reduce((s, r) => s + r.watts * r.quantity * r.hours_per_day, 0);

  // Recalculate shortly after the user stops typing (debounce), cancelling stale calls.
  useEffect(() => {
    if (totalWh <= 0) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      planSolar(
        {
          city,
          appliances: rows.map(toAppliance),
          panel_watts: panelWatts,
          backup_hours: backupHours,
          system_voltage: voltage,
          chemistry,
        },
        controller.signal,
      )
        .then((data) => {
          setPlan(data);
          setError(null);
        })
        .catch((e: unknown) => {
          if (e instanceof DOMException && e.name === "AbortError") return;
          setError("Could not calculate right now. Check the values and try again.");
        });
    }, 400);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [rows, city, panelWatts, backupHours, voltage, chemistry, totalWh]);

  function update(id: number, patch: Partial<Appliance>) {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }
  function add(item: Appliance) {
    const id = nextId.current++;
    setRows((prev) => (prev.length >= 40 ? prev : [...prev, { ...toAppliance(item), id }]));
  }
  function remove(id: number) {
    setRows((prev) => prev.filter((r) => r.id !== id));
  }
  const num = (v: string, max: number) => Math.min(max, Math.max(0, Number(v) || 0));

  const shown = totalWh > 0 ? plan : null;
  const design = shown?.seasons.find((s) => s.season === shown.design_season);

  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <PageHeader
        eyebrow="Solar Planner"
        title="How big should my solar system be?"
        description="List what you run at home, shop or office, and in which season. We size the panels and inverter for your summer load (the AC season), check winter too, and size a backup battery, using 3 years of real sunlight for your city."
      />

      <div className="space-y-6">
        <Card className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">1 · Your load</h2>
            <span className="text-sm text-zinc-500">
              ☀ Day = runs in the solar window (summer 8–4, winter 9–3) · 🔋 = needed during load-shedding
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-zinc-500">
                  <th className="pb-2 font-medium">Item</th>
                  <th className="pb-2 font-medium">Watts</th>
                  <th className="pb-2 font-medium">Qty</th>
                  <th className="pb-2 font-medium">Hours/day</th>
                  <th className="pb-2 font-medium">Season</th>
                  <th className="pb-2 text-center font-medium">☀ Day</th>
                  <th className="pb-2 text-center font-medium">🔋 Backup</th>
                  <th className="pb-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2 pr-2">
                      <input
                        aria-label="Item name"
                        value={r.name}
                        maxLength={40}
                        onChange={(e) => update(r.id, { name: e.target.value })}
                        className={inputClass}
                      />
                    </td>
                    <td className="w-24 py-2 pr-2">
                      <input
                        aria-label={`${r.name} watts`}
                        type="number"
                        min={1}
                        max={20000}
                        value={r.watts}
                        onChange={(e) => update(r.id, { watts: num(e.target.value, 20000) })}
                        className={inputClass}
                      />
                    </td>
                    <td className="w-16 py-2 pr-2">
                      <input
                        aria-label={`${r.name} quantity`}
                        type="number"
                        min={1}
                        max={100}
                        value={r.quantity}
                        onChange={(e) => update(r.id, { quantity: Math.round(num(e.target.value, 100)) })}
                        className={inputClass}
                      />
                    </td>
                    <td className="w-20 py-2 pr-2">
                      <input
                        aria-label={`${r.name} hours per day`}
                        type="number"
                        min={0}
                        max={24}
                        step={0.5}
                        value={r.hours_per_day}
                        onChange={(e) => update(r.id, { hours_per_day: num(e.target.value, 24) })}
                        className={inputClass}
                      />
                    </td>
                    <td className="w-32 py-2 pr-2">
                      <select
                        aria-label={`${r.name} season`}
                        value={r.season}
                        onChange={(e) => update(r.id, { season: e.target.value as Season })}
                        className={inputClass}
                      >
                        {SEASONS.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2 text-center">
                      <input
                        aria-label={`${r.name} runs in the daytime`}
                        type="checkbox"
                        checked={r.daytime}
                        onChange={(e) => update(r.id, { daytime: e.target.checked })}
                        className="h-4 w-4 accent-amber-500"
                      />
                    </td>
                    <td className="py-2 text-center">
                      <input
                        aria-label={`${r.name} needs backup`}
                        type="checkbox"
                        checked={r.backup}
                        onChange={(e) => update(r.id, { backup: e.target.checked })}
                        className="h-4 w-4 accent-amber-500"
                      />
                    </td>
                    <td className="py-2 text-right">
                      <button
                        type="button"
                        aria-label={`Remove ${r.name}`}
                        onClick={() => remove(r.id)}
                        className="rounded-full px-2 text-zinc-400 transition hover:bg-red-50 hover:text-red-600"
                      >
                        ✕
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-zinc-500">Quick add</p>
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((p) => (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => add({ ...p, quantity: 1 })}
                  className="rounded-full border border-zinc-200 bg-white px-3 py-1 text-sm transition hover:border-amber-500 hover:text-amber-700"
                >
                  {p.icon} {p.name}
                </button>
              ))}
              <button
                type="button"
                onClick={() =>
                  add({
                    name: "Custom load",
                    watts: 100,
                    quantity: 1,
                    hours_per_day: 1,
                    season: "all_year",
                    daytime: false,
                    backup: false,
                  })
                }
                className="rounded-full bg-zinc-900 px-3 py-1 text-sm font-medium text-white transition hover:bg-zinc-700"
              >
                + Custom item
              </button>
            </div>
          </div>
        </Card>

        <div className="grid gap-6 lg:grid-cols-5">
          <Card className="space-y-6 lg:col-span-2 lg:self-start">
            <div className="space-y-2">
              <h2 className="text-lg font-semibold">2 · City</h2>
              <select
                aria-label="City"
                value={city}
                onChange={(e) => setCity(e.target.value as City)}
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm focus:border-amber-500 focus:outline-none"
              >
                {CITIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <h2 className="text-lg font-semibold">3 · Panel size</h2>
              <div className="flex items-center gap-2">
                <input
                  aria-label="Panel watts"
                  type="number"
                  min={300}
                  max={800}
                  step={5}
                  value={panelWatts}
                  onChange={(e) => setPanelWatts(Math.round(num(e.target.value, 800)))}
                  className={inputClass}
                />
                <span className="shrink-0 text-sm text-zinc-500">W per panel</span>
              </div>
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold">4 · Backup time</h2>
                <span className="text-lg font-bold text-amber-600">{backupHours} h</span>
              </div>
              <input
                aria-label="Backup hours"
                type="range"
                min={1}
                max={12}
                value={backupHours}
                onChange={(e) => setBackupHours(Number(e.target.value))}
                className="w-full accent-amber-500"
              />
              <div className="flex flex-wrap gap-3 pt-1">
                <Segmented options={VOLTAGES} value={voltage} onChange={setVoltage} format={(v) => `${v} V`} />
                <Segmented
                  options={CHEMISTRIES.map((c) => c.id)}
                  value={chemistry}
                  onChange={setChemistry}
                  format={(id) => CHEMISTRIES.find((c) => c.id === id)!.label}
                />
              </div>
            </div>
          </Card>

          <div className="space-y-4 lg:col-span-3">
            {error && <ErrorBox>{error}</ErrorBox>}
            {totalWh <= 0 && (
              <Card>
                <p className="text-zinc-600">Add an appliance with some hours of use to see your plan.</p>
              </Card>
            )}

            {shown && design && (
              <div className="rounded-2xl bg-linear-to-br from-amber-400 to-orange-500 p-6 text-white shadow-sm">
                <p className="text-sm text-white/85">Recommended system for {shown.city}</p>
                <p className="mt-1 text-4xl font-bold tabular-nums">
                  {shown.installed_kw} kW <span className="text-xl font-semibold text-white/85">of panels</span>
                </p>
                <p className="mt-1 text-white/90">
                  {shown.panels} × {shown.panel_watts} W panels · {shown.inverter_kw} kW inverter · ≈{" "}
                  {shown.panel_area_m2} m² of roof
                </p>
                <p className="mt-3 text-sm text-white/85">
                  Sized for {shown.design_season} because{" "}
                  {shown.design_reason === "energy"
                    ? `it needs the most energy (${design.daily_kwh} kWh a day).`
                    : `the daytime load (${(design.daytime_load_w / 1000).toFixed(2)} kW at noon) needs more panels than the daily energy does.`}
                </p>
                <p className="mt-3 text-xs text-white/80">
                  Same size with other panels:{" "}
                  {PANEL_CHOICES.map((w) => `${Math.ceil((shown.required_kw * 1000) / w)} × ${w} W`).join(" · ")}
                </p>
              </div>
            )}

            {shown && (
              <div className="grid gap-4 md:grid-cols-2">
                {shown.seasons.map((s) => (
                  <SeasonCard key={s.season} s={s} design={s.season === shown.design_season} />
                ))}
              </div>
            )}

            {shown && (
              <Card className="space-y-2">
                <h3 className="font-semibold">🔋 Backup battery</h3>
                {shown.battery ? (
                  <>
                    <p className="text-3xl font-bold tabular-nums">
                      {(shown.battery.battery_wh / 1000).toFixed(1)}{" "}
                      <span className="text-lg font-semibold text-zinc-500">kWh</span>
                    </p>
                    <p className="text-sm text-zinc-600">
                      Runs the 🔋 items ({shown.backup_load_w.toLocaleString()} W) for {backupHours} h ·{" "}
                      {Math.ceil(shown.battery.battery_ah)} Ah @ {voltage} V ·{" "}
                      {Math.round(shown.battery.usable_depth * 100)}% usable
                    </p>
                  </>
                ) : (
                  <p className="text-sm text-zinc-600">Tick 🔋 on the items you need during load-shedding.</p>
                )}
              </Card>
            )}

            {shown && (
              <details className="rounded-2xl border border-zinc-200 bg-white p-5 text-sm text-zinc-600 shadow-sm">
                <summary className="cursor-pointer font-semibold text-zinc-900">How we calculate</summary>
                <ul className="mt-3 list-disc space-y-1.5 pl-5">
                  <li>Each season&apos;s load = all-year items + that season&apos;s items (AC in summer, geyser in winter).</li>
                  <li>
                    Energy check: panels = daily kWh ÷ (sun-hours × {shown.performance_ratio}). The{" "}
                    {shown.performance_ratio} covers heat, dust, wiring and inverter losses.
                  </li>
                  <li>
                    Sun-hours are your city&apos;s real averages for the season (3 years of data). The 8–4 / 9–3 window
                    is daylight, but panels give full power only near noon, so these are fewer than the window&apos;s
                    hours.
                  </li>
                  <li>
                    Midday check: the ☀ Day items running together ÷ {shown.midday_output} (panels give about{" "}
                    {Math.round(shown.midday_output * 100)}% of their rating at noon). The bigger check wins.
                  </li>
                  <li>Inverter = everything in the busier season at once × 1.25 for motor start-up, and big enough for the panels.</li>
                  <li>Battery = 🔋 items in the season that needs more backup, for the chosen hours.</li>
                </ul>
              </details>
            )}

            <p className="text-xs text-zinc-500">
              Estimates only. A qualified installer should check your roof, wiring and earthing before you buy.{" "}
              <Link href="/battery" className="font-medium text-amber-700 hover:underline">
                Compare battery types →
              </Link>
            </p>
          </div>
        </div>
      </div>
      <HowItsBuilt id="solar" />
    </main>
  );
}
