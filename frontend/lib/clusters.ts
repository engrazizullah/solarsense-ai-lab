// Typed client for Usage Patterns (mirrors backend scripts/train_clusters.py report).

export type ClusterInfo = {
  cluster: number;
  label: string;
  emoji: string;
  days: number;
  share_pct: number;
  avg_irradiance: number;
  avg_temp_max: number;
  avg_temp_range: number;
  avg_rain_mm: number;
};
export type ClusterReport = {
  trained_at: string;
  n_days: number;
  features: { key: string; label: string }[];
  k_scores: { k: number; inertia: number; silhouette: number }[];
  chosen_k: number;
  clusters: ClusterInfo[];
  pca_explained_pct: number;
  points: { x: number; y: number; cluster: number; city: string; day: string }[];
  monthly: Record<string, { month: number; shares: Record<string, number> }[]>;
};
export type DayType = { cluster: number; label: string; emoji: string };

export async function getClusterReport(): Promise<ClusterReport> {
  const res = await fetch("/api/clusters/report");
  if (!res.ok) throw new Error(`Clusters API failed with status ${res.status}`);
  return (await res.json()) as ClusterReport;
}

export async function classifyDay(input: {
  irradiance_kwh_m2: number;
  temp_max_c: number;
  temp_min_c: number;
  precipitation_mm: number;
}): Promise<DayType> {
  const res = await fetch("/api/clusters/classify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (res.status === 422) throw new Error("Check the values: minimum temperature can’t be above the maximum.");
  if (!res.ok) throw new Error("Could not classify this day right now.");
  return (await res.json()) as DayType;
}
