// Typed client for the DSA Engine (mirrors backend/app/services/dsa.py analyse()).

export type DayValue = { day: string; kwh: number };
export type Benchmark = {
  problem: string;
  optimised: string;
  naive: string;
  classic: string;
  optimised_ms: number;
  naive_ms: number;
  speedup: number | null;
  worst_optimised_ms: number | null;
  worst_naive_ms: number | null;
};
export type DsaReport = {
  city: string;
  n_days: number;
  first_day: string;
  last_day: string;
  top_k: DayValue[];
  best_window: { start: string; end: string; total: number; average: number };
  longest_streak: { start: string | null; end: string | null; length: number; threshold: number };
  sunnier_wait: (DayValue & { wait_days: number })[];
  search: { target: string; index: number; binary_steps: number; linear_steps: number };
  benchmarks: Benchmark[];
};

export async function runDsa(city: string, k: number, window: number, threshold: number): Promise<DsaReport> {
  const params = new URLSearchParams({ city, k: String(k), window: String(window), threshold: String(threshold) });
  const res = await fetch(`/api/dsa/run?${params}`);
  if (!res.ok) throw new Error(`DSA API failed with status ${res.status}`);
  return (await res.json()) as DsaReport;
}
