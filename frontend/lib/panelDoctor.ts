// Typed client for the Panel Doctor API (mirrors backend/app/ml/panel_doctor.py).

export type Severity = "ok" | "medium" | "high";

export interface Score {
  label: string;
  probability: number;
}

export interface Diagnosis {
  label: string;
  confidence: number;
  confident: boolean;
  title: string;
  severity: Severity;
  advice: string;
  scores: Score[];
}

export interface ClassMetrics {
  precision: number;
  recall: number;
  f1: number;
  support: number;
}

export interface ModelCard {
  arch: string;
  labels: string[];
  image_size: number;
  trained_at: string;
  dataset: {
    name: string;
    url: string;
    license: string;
    train_images: number;
    valid_images: number;
    test_images: number;
  };
  test: {
    accuracy: number;
    macro_f1: number;
    per_class: Record<string, ClassMetrics>;
    confusion_matrix: number[][];
  };
  validation: { accuracy: number; macro_f1: number };
  onnx_size_mb: number;
  low_confidence_threshold: number;
}

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export async function checkPanel(file: File): Promise<Diagnosis> {
  const form = new FormData();
  form.append("file", file);

  const response = await fetch("/api/panel-doctor/check", { method: "POST", body: form });
  if (!response.ok) {
    // Our API returns short, safe messages for 400/413/429; anything else stays generic.
    const body = await response.json().catch(() => null);
    const message =
      [400, 413, 429].includes(response.status) && typeof body?.detail === "string"
        ? body.detail
        : "Could not check this photo right now. Please try again.";
    throw new Error(message);
  }
  return response.json();
}

export async function getModelCard(): Promise<ModelCard> {
  const response = await fetch("/api/panel-doctor/model");
  if (!response.ok) throw new Error("Model details are not available right now.");
  return response.json();
}
