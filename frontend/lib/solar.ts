// Typed client for the Solar Planner API (mirrors backend/app/schemas/solar.py).

import type { BatteryResult, Chemistry } from "@/lib/battery";

export type City = "Islamabad" | "Karachi" | "Lahore" | "Multan" | "Rahim Yar Khan";
export type Season = "all_year" | "summer" | "winter";

export interface Appliance {
  name: string;
  watts: number;
  quantity: number;
  hours_per_day: number;
  season: Season;
  daytime: boolean;
  backup: boolean;
}

export interface SolarPlanRequest {
  city: City;
  appliances: Appliance[];
  panel_watts: number;
  backup_hours: number;
  system_voltage: 12 | 24 | 48;
  chemistry: Chemistry;
}

export interface SeasonLoad {
  season: "summer" | "winter";
  months: string;
  solar_window: string;
  sun_hours: number;
  daily_kwh: number;
  monthly_kwh: number;
  peak_load_w: number;
  daytime_load_w: number;
  daytime_kwh: number;
  panels_needed_kw: number;
  energy_check_kw: number;
  midday_check_kw: number;
  units_per_month: number;
  coverage_pct: number | null;
}

export interface SolarPlanResult {
  city: City;
  performance_ratio: number;
  midday_output: number;
  seasons: SeasonLoad[];
  design_season: "summer" | "winter";
  design_reason: "energy" | "midday_load";
  required_kw: number;
  panel_watts: number;
  panels: number;
  installed_kw: number;
  panel_area_m2: number;
  inverter_kw: number;
  backup_load_w: number;
  battery: BatteryResult | null;
}

export async function planSolar(request: SolarPlanRequest, signal?: AbortSignal): Promise<SolarPlanResult> {
  const response = await fetch("/api/solar/plan", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
    signal,
  });
  if (!response.ok) {
    throw new Error(`Solar plan API failed with status ${response.status}`);
  }
  return response.json();
}
