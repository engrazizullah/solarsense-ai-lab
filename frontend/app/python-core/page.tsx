"use client";

import { useState } from "react";

import { Card, ErrorBox, PageHeader, Stat } from "@/components/ui";
import { type ColumnSummary, type ProfileResponse, profileCsv } from "@/lib/pythonCore";
import HowItsBuilt from "@/components/HowItsBuilt";

const KIND_STYLE: Record<ColumnSummary["kind"], string> = {
  numeric: "bg-sky-50 text-sky-700",
  date: "bg-violet-50 text-violet-700",
  text: "bg-zinc-100 text-zinc-700",
  empty: "bg-red-50 text-red-700",
};

function fmt(value: number | null): string {
  return value === null ? "—" : value.toLocaleString(undefined, { maximumFractionDigits: 3 });
}

export default function PythonCorePage() {
  const [file, setFile] = useState<File | null>(null);
  const [report, setReport] = useState<ProfileResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function analyse(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) return;
    setLoading(true);
    setError(null);
    setReport(null);
    try {
      setReport(await profileCsv(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  const missingCells = report?.columns.reduce((sum, c) => sum + c.missing, 0) ?? 0;

  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <PageHeader
        eyebrow="Data Check"
        title="Check your solar data in seconds"
        description="Upload a CSV export from your inverter or energy meter. We find missing values, duplicate rows and the type of every column."
      />

      <Card>
        <form onSubmit={analyse}>
          <label
            htmlFor="csv"
            className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-zinc-300 bg-zinc-50 px-6 py-12 text-center transition hover:border-amber-400 hover:bg-amber-50/60"
          >
            <span className="text-4xl">📄</span>
            <span className="font-semibold">{file ? file.name : "Choose a CSV file"}</span>
            <span className="text-sm text-zinc-500">
              {file ? `${(file.size / 1024).toFixed(1)} KB · click to change` : "Click to browse · .csv only · up to 5 MB"}
            </span>
            <input
              id="csv"
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </label>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <a
              href="/samples/sample_readings.csv"
              download
              className="text-sm font-medium text-amber-700 hover:underline"
            >
              No file handy? Download a sample CSV
            </a>
            <button
              type="submit"
              disabled={!file || loading}
              className="rounded-full bg-zinc-900 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-zinc-700 disabled:opacity-40"
            >
              {loading ? "Analysing…" : "Analyse file"}
            </button>
          </div>
        </form>
      </Card>

      {error && (
        <div className="mt-6">
          <ErrorBox>{error}</ErrorBox>
        </div>
      )}

      {report && (
        <section aria-labelledby="report-heading" className="mt-10 space-y-6">
          <h2 id="report-heading" className="text-2xl font-bold tracking-tight">
            Report
          </h2>
          <div className="grid gap-4 sm:grid-cols-4">
            <Stat label="Rows" value={report.rows.toLocaleString()} />
            <Stat label="Columns" value={report.columns.length} />
            <Stat
              label="Duplicate rows"
              value={report.duplicate_rows.toLocaleString()}
              hint={report.duplicate_rows ? "Same reading logged twice" : "None found"}
            />
            <Stat label="Missing cells" value={missingCells.toLocaleString()} hint="Empty, NA, null or nan" />
          </div>

          <Card className="overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-zinc-200 text-xs uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="px-5 py-3">Column</th>
                  <th className="px-5 py-3">Type</th>
                  <th className="px-5 py-3">Missing</th>
                  <th className="px-5 py-3">Unique</th>
                  <th className="px-5 py-3">Min</th>
                  <th className="px-5 py-3">Max</th>
                  <th className="px-5 py-3">Mean</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {report.columns.map((c) => (
                  <tr key={c.name} className="hover:bg-zinc-50">
                    <td className="px-5 py-3 font-medium">{c.name}</td>
                    <td className="px-5 py-3">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${KIND_STYLE[c.kind]}`}>
                        {c.kind}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-16 rounded-full bg-zinc-100">
                          <div
                            className={`h-1.5 rounded-full ${c.missing_pct > 10 ? "bg-red-500" : "bg-amber-500"}`}
                            style={{ width: `${Math.min(100, c.missing_pct)}%` }}
                          />
                        </div>
                        <span className="tabular-nums text-zinc-600">
                          {c.missing} ({c.missing_pct}%)
                        </span>
                      </div>
                    </td>
                    <td className="px-5 py-3 tabular-nums">{c.unique}</td>
                    <td className="px-5 py-3 tabular-nums">{fmt(c.minimum)}</td>
                    <td className="px-5 py-3 tabular-nums">{fmt(c.maximum)}</td>
                    <td className="px-5 py-3 tabular-nums">{fmt(c.mean)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </section>
      )}

      <p className="mt-10 text-sm text-zinc-500">
        Under the hood: plain Python with generators, a dataclass and a timing decorator, streamed row by row so
        large files use little memory, and checked against Pandas.
      </p>
      <HowItsBuilt id="dataCheck" />
    </main>
  );
}
