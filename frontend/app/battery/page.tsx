"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { Card, ErrorBox, PageHeader, Segmented } from "@/components/ui";
import { type BatteryResult, type Chemistry, sizeBattery } from "@/lib/battery";
import HowItsBuilt from "@/components/HowItsBuilt";

const APPLIANCES = [
  { name: "Ceiling fan", watts: 80, icon: "🌀" },
  { name: "LED bulb", watts: 12, icon: "💡" },
  { name: "Refrigerator", watts: 150, icon: "🧊" },
  { name: "LED TV", watts: 100, icon: "📺" },
  { name: "Wi-Fi router + laptop", watts: 60, icon: "💻" },
  { name: "Water pump (1 HP)", watts: 750, icon: "🚰" },
  { name: "Inverter AC (1.5 ton)", watts: 1200, icon: "❄️" },
];

const CHEMISTRIES: { id: Chemistry; label: string; note: string }[] = [
  { id: "lead_acid", label: "Lead-acid", note: "Lowest upfront cost; only about half the capacity is usable." },
  { id: "lifepo4", label: "Lithium (LiFePO4)", note: "Most of the capacity is usable; long cycle life." },
  { id: "sodium_ion", label: "Sodium-ion", note: "Newer chemistry; deep usable capacity." },
];

const VOLTAGES = [12, 24, 48] as const;
type Voltage = (typeof VOLTAGES)[number];

function StepTitle({ n, title, right }: { n: number; title: string; right?: string }) {
  return (
    <div className="flex items-center justify-between">
      <h2 className="flex items-center gap-3 text-lg font-semibold">
        <span className="grid h-7 w-7 place-items-center rounded-full bg-amber-100 text-sm font-bold text-amber-800">
          {n}
        </span>
        {title}
      </h2>
      {right && <span className="text-lg font-bold text-amber-600">{right}</span>}
    </div>
  );
}

export default function BatteryPage() {
  const [counts, setCounts] = useState<number[]>([3, 6, 1, 1, 1, 0, 0]);
  const [hours, setHours] = useState(4);
  const [voltage, setVoltage] = useState<Voltage>(24);
  const [results, setResults] = useState<BatteryResult[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = APPLIANCES.reduce((sum, item, i) => sum + item.watts * counts[i], 0);

  // Ask the API for all three chemistries whenever load, hours or voltage change.
  useEffect(() => {
    if (load === 0) return;
    let cancelled = false;
    Promise.all(
      CHEMISTRIES.map((c) =>
        sizeBattery({ load_watts: load, backup_hours: hours, system_voltage: voltage, chemistry: c.id }),
      ),
    )
      .then((data) => {
        if (!cancelled) {
          setResults(data);
          setError(null);
        }
      })
      .catch(() => {
        if (!cancelled) setError("Could not calculate right now. Please try again.");
      });
    return () => {
      cancelled = true;
    };
  }, [load, hours, voltage]);

  function change(index: number, delta: number) {
    setCounts((prev) => prev.map((c, i) => (i === index ? Math.min(20, Math.max(0, c + delta)) : c)));
  }

  const shown = load === 0 ? [] : results;
  const smallest = shown.length ? Math.min(...shown.map((r) => r.battery_wh)) : null;

  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <PageHeader
        eyebrow="Battery Calculator"
        title="How much battery do I need?"
        description="Pick what you want to run during load-shedding and for how long. We size the battery bank for three battery types."
      />

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="space-y-10 lg:col-span-3">
          <section>
            <StepTitle n={1} title="Your appliances" />
            <ul className="mt-4 divide-y divide-zinc-100">
              {APPLIANCES.map((item, i) => (
                <li key={item.name} className="flex items-center justify-between gap-4 py-3">
                  <span className="flex items-center gap-3">
                    <span className="grid h-10 w-10 place-items-center rounded-xl bg-amber-50 text-lg">
                      {item.icon}
                    </span>
                    <span>
                      <span className="block font-medium">{item.name}</span>
                      <span className="block text-xs text-zinc-500">{item.watts} W each</span>
                    </span>
                  </span>
                  <span className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label={`Fewer ${item.name}`}
                      onClick={() => change(i, -1)}
                      disabled={counts[i] === 0}
                      className="grid h-10 w-10 place-items-center rounded-full border border-zinc-300 text-lg transition hover:border-amber-500 hover:text-amber-600 disabled:opacity-30"
                    >
                      −
                    </button>
                    <span className="w-6 text-center font-semibold tabular-nums">{counts[i]}</span>
                    <button
                      type="button"
                      aria-label={`More ${item.name}`}
                      onClick={() => change(i, 1)}
                      className="grid h-10 w-10 place-items-center rounded-full border border-zinc-300 text-lg transition hover:border-amber-500 hover:text-amber-600"
                    >
                      +
                    </button>
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex items-center justify-between rounded-xl bg-zinc-50 px-4 py-3">
              <span className="text-sm text-zinc-600">Total load</span>
              <span className="text-lg font-bold tabular-nums">{load.toLocaleString()} W</span>
            </div>
          </section>

          <section>
            <StepTitle n={2} title="Backup time" right={`${hours} h`} />
            <label htmlFor="hours" className="sr-only">
              Backup hours
            </label>
            <input
              id="hours"
              type="range"
              min={1}
              max={12}
              value={hours}
              onChange={(e) => setHours(Number(e.target.value))}
              className="mt-5 w-full accent-amber-500"
            />
            <div className="mt-1 flex justify-between text-xs text-zinc-500">
              <span>1 h</span>
              <span>12 h</span>
            </div>
          </section>

          <section>
            <StepTitle n={3} title="System voltage" />
            <div className="mt-4">
              <Segmented options={VOLTAGES} value={voltage} onChange={setVoltage} format={(v) => `${v} V`} />
            </div>
            <p className="mt-3 text-sm text-zinc-500">
              Higher voltage means lower current, thinner cables and less heat in the wiring.
            </p>
          </section>
        </Card>

        <div className="space-y-4 lg:sticky lg:top-24 lg:col-span-2 lg:self-start">
          <div className="rounded-2xl bg-linear-to-br from-amber-400 to-orange-500 p-6 text-white shadow-sm">
            <p className="text-sm text-white/85">Energy your appliances use</p>
            <p className="mt-1 text-4xl font-bold tabular-nums">{((load * hours) / 1000).toFixed(1)} kWh</p>
            <p className="text-sm text-white/85">
              {load.toLocaleString()} W × {hours} h
            </p>
          </div>

          {error && <ErrorBox>{error}</ErrorBox>}
          {load === 0 && (
            <Card>
              <p className="text-zinc-600">Add at least one appliance to see results.</p>
            </Card>
          )}

          {shown.map((r, i) => (
            <Card key={r.chemistry} className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold">{CHEMISTRIES[i].label}</h3>
                {r.battery_wh === smallest && (
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                    Smallest bank
                  </span>
                )}
              </div>
              <p className="text-3xl font-bold tabular-nums">
                {Math.ceil(r.battery_ah)} <span className="text-lg font-semibold text-zinc-500">Ah @ {voltage} V</span>
              </p>
              <p className="text-sm text-zinc-600">
                {(r.battery_wh / 1000).toFixed(1)} kWh bank · {Math.round(r.usable_depth * 100)}% usable · ≈{" "}
                {r.units_12v_100ah} × 12 V 100 Ah
              </p>
              <p className="text-xs text-zinc-500">{CHEMISTRIES[i].note}</p>
            </Card>
          ))}

          <p className="text-xs text-zinc-500">
            Estimates only. Always follow your battery and inverter datasheets.{" "}
            <Link href="/blog/choosing-a-home-battery" className="font-medium text-amber-700 hover:underline">
              How to choose a battery →
            </Link>
          </p>
        </div>
      </div>
      <HowItsBuilt id="battery" />
    </main>
  );
}
