"use client";

import { useEffect, useState } from "react";

import HowItsBuilt from "@/components/HowItsBuilt";
import { Card, ErrorBox, PageHeader, Stat } from "@/components/ui";
import {
  checkPanel,
  type Diagnosis,
  getModelCard,
  MAX_PHOTO_BYTES,
  type ModelCard,
  type Severity,
} from "@/lib/panelDoctor";

const NAMES: Record<string, string> = {
  "Bird-drop": "Bird droppings",
  Clean: "Clean",
  Dusty: "Dusty",
  "Electrical-damage": "Electrical damage",
  "Physical-Damage": "Physical damage",
  "Snow-Covered": "Snow covered",
};

const SEVERITY: Record<Severity, { badge: string; label: string; icon: string }> = {
  ok: { badge: "bg-emerald-50 text-emerald-700 ring-emerald-200", label: "All good", icon: "✅" },
  medium: { badge: "bg-amber-50 text-amber-800 ring-amber-200", label: "Needs cleaning", icon: "🧽" },
  high: { badge: "bg-red-50 text-red-700 ring-red-200", label: "Needs a technician", icon: "⚠️" },
};

const name = (label: string) => NAMES[label] ?? label;
const pct = (x: number) => `${Math.round(x * 100)}%`;

export default function PanelDoctorPage() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [result, setResult] = useState<Diagnosis | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [card, setCard] = useState<ModelCard | null>(null);

  useEffect(() => {
    getModelCard().then(setCard).catch(() => setCard(null));
  }, []);

  // Free the preview image's memory when it changes or the page closes.
  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  function choose(chosen: File | null) {
    setResult(null);
    setError(null);
    if (!chosen) return;
    if (chosen.size > MAX_PHOTO_BYTES) {
      setFile(null);
      setPreview(null);
      setError("This photo is over 5 MB. Please choose a smaller one.");
      return;
    }
    setFile(chosen);
    setPreview(URL.createObjectURL(chosen));
  }

  async function check(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      setResult(await checkPanel(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <PageHeader
        eyebrow="Panel Doctor · Computer Vision"
        title="Is your solar panel dirty or damaged?"
        description="Take a clear photo of one panel. A deep-learning model trained on labelled panel photos tells you if it is clean, dusty, covered in bird droppings or snow, or shows signs of damage."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <form onSubmit={check} className="space-y-5">
            <label
              htmlFor="photo"
              className="flex min-h-64 cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-2xl border-2 border-dashed border-zinc-300 bg-zinc-50 text-center transition hover:border-amber-400 hover:bg-amber-50/60"
            >
              {preview ? (
                // eslint-disable-next-line @next/next/no-img-element -- local preview of the user's own file
                <img src={preview} alt="Your panel photo" className="max-h-80 w-full object-contain" />
              ) : (
                <>
                  <span className="text-4xl">📷</span>
                  <span className="font-semibold">Take or choose a photo</span>
                  <span className="px-6 text-sm text-zinc-500">JPG, PNG or WEBP · up to 5 MB · one panel, filling most of the photo</span>
                </>
              )}
              <input
                id="photo"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                className="sr-only"
                onChange={(e) => choose(e.target.files?.[0] ?? null)}
              />
            </label>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm text-zinc-500">
                {file ? `${file.name} · ${(file.size / 1024 / 1024).toFixed(1)} MB` : "Your photo is checked and not stored."}
              </span>
              <button
                type="submit"
                disabled={!file || loading}
                className="rounded-full bg-zinc-900 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {loading ? "Checking…" : "Check panel"}
              </button>
            </div>
          </form>
        </Card>

        <div className="space-y-4">
          {error && <ErrorBox>{error}</ErrorBox>}

          {!result && !error && (
            <Card className="flex min-h-64 items-center justify-center text-center text-zinc-500">
              <p>Your result will appear here.</p>
            </Card>
          )}

          {result && (
            <Card className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-2xl font-bold">
                  {result.confident ? result.title : `Not sure · best guess: ${name(result.label)}`}
                </h2>
                {result.confident ? (
                  <span className={`rounded-full px-3 py-1 text-sm font-semibold ring-1 ${SEVERITY[result.severity].badge}`}>
                    {SEVERITY[result.severity].icon} {SEVERITY[result.severity].label}
                  </span>
                ) : (
                  <span className="rounded-full bg-zinc-100 px-3 py-1 text-sm font-semibold text-zinc-600 ring-1 ring-zinc-200">
                    ❔ Uncertain
                  </span>
                )}
              </div>

              {!result.confident && (
                <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                  The model is not sure about this photo ({pct(result.confidence)}). Try a closer, well-lit photo of a
                  single panel, or ask a technician to look.
                </p>
              )}

              <p className="text-zinc-700">
                {!result.confident && <span className="font-semibold">If it is {name(result.label).toLowerCase()}: </span>}
                {result.advice}
              </p>

              <div className="space-y-2">
                <p className="text-sm font-semibold text-zinc-500">Model confidence for each condition</p>
                {result.scores.map((s) => (
                  <div key={s.label} className="grid grid-cols-[9rem_1fr_3rem] items-center gap-3 text-sm">
                    <span className={s.label === result.label ? "font-semibold" : "text-zinc-600"}>{name(s.label)}</span>
                    <div className="h-2.5 overflow-hidden rounded-full bg-zinc-100">
                      <div
                        className={`h-full rounded-full ${s.label === result.label ? "bg-amber-500" : "bg-zinc-300"}`}
                        style={{ width: `${Math.max(s.probability * 100, 1)}%` }}
                      />
                    </div>
                    <span className="text-right tabular-nums text-zinc-500">{pct(s.probability)}</span>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      </div>

      {card && <ModelCardSection card={card} />}

      <HowItsBuilt id="panelDoctor" />
    </main>
  );
}

function ModelCardSection({ card }: { card: ModelCard }) {
  const { test, dataset, labels } = card;
  const maxCell = Math.max(...test.confusion_matrix.flat());

  return (
    <section className="mt-16 space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Model card</h2>
        <p className="mt-1 max-w-3xl text-zinc-600">
          How well the model did on {dataset.test_images} test photos it never saw during training. These numbers are
          from a small test set, so treat them as a guide, not a guarantee.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <Stat label="Test accuracy" value={pct(test.accuracy)} hint="Photos labelled correctly" />
        <Stat label="Macro-F1" value={test.macro_f1.toFixed(2)} hint="Average over the 6 classes" />
        <Stat label="Model" value="MobileNetV3" hint={`Small · ${card.onnx_size_mb} MB · ONNX`} />
        <Stat label="Training photos" value={dataset.train_images.toLocaleString()} hint="Transfer learning from ImageNet" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h3 className="font-semibold">Per class (test set)</h3>
          <table className="mt-4 w-full text-sm">
            <thead className="text-left text-zinc-500">
              <tr>
                <th className="pb-2 font-medium">Condition</th>
                <th className="pb-2 text-right font-medium">Recall</th>
                <th className="pb-2 text-right font-medium">Precision</th>
                <th className="pb-2 text-right font-medium">Photos</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {labels.map((l) => {
                const m = test.per_class[l];
                return (
                  <tr key={l}>
                    <td className="py-2">{name(l)}</td>
                    <td className={`py-2 text-right tabular-nums ${m.recall < 0.6 ? "font-semibold text-red-600" : ""}`}>
                      {pct(m.recall)}
                    </td>
                    <td className="py-2 text-right tabular-nums">{pct(m.precision)}</td>
                    <td className="py-2 text-right tabular-nums text-zinc-500">{m.support}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-zinc-500">
            Recall: of the panels that really have this condition, how many the model found. Precision: when the model
            says this condition, how often it is right.
          </p>
        </Card>

        <Card>
          <h3 className="font-semibold">Confusion matrix (test set)</h3>
          <div className="mt-4 overflow-x-auto">
            <table className="text-xs">
              <thead>
                <tr>
                  <th className="p-1 text-left font-medium text-zinc-500">Actual ↓ / Predicted →</th>
                  {labels.map((l) => (
                    <th key={l} className="w-12 p-1 font-medium text-zinc-500" title={name(l)}>
                      {name(l).split(" ")[0]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {test.confusion_matrix.map((row, i) => (
                  <tr key={labels[i]}>
                    <td className="p-1 pr-3 font-medium whitespace-nowrap">{name(labels[i])}</td>
                    {row.map((v, j) => (
                      <td key={j} className="p-0.5">
                        <div
                          className={`grid h-10 w-12 place-items-center rounded-md tabular-nums ${
                            v === 0 ? "text-zinc-300" : i === j ? "font-semibold text-white" : "font-semibold text-red-700"
                          }`}
                          style={{
                            backgroundColor:
                              v === 0
                                ? "#fafafa"
                                : i === j
                                  ? `rgba(217, 119, 6, ${0.35 + 0.65 * (v / maxCell)})`
                                  : "#fee2e2",
                          }}
                        >
                          {v}
                        </div>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-zinc-500">
            Diagonal (orange) = correct. Red cells = mistakes, for example damaged panels taken for bird droppings.
          </p>
        </Card>
      </div>

      <Card className="space-y-3 text-sm text-zinc-700">
        <h3 className="font-semibold text-zinc-900">Limitations</h3>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            Small or hairline cracks can be missed: in testing, some damaged panels were taken for bird droppings. If you
            suspect damage, get a technician to inspect.
          </li>
          <li>It checks one panel per photo. Wide shots of a whole roof, or very dark photos, are less reliable.</li>
          <li>The training photos come from a public dataset, so local dust, panel types and lighting may look different.</li>
          <li>This is a learning project and an early warning, not a professional inspection.</li>
        </ul>
        <p className="pt-2 text-xs text-zinc-500">
          Dataset:{" "}
          <a href={dataset.url} className="underline hover:text-amber-600" target="_blank" rel="noreferrer">
            {dataset.name}
          </a>{" "}
          ({dataset.license}). Model trained on {card.trained_at.slice(0, 10)}.
        </p>
      </Card>
    </section>
  );
}
