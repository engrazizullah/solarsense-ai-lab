"use client";

import { useState } from "react";

import { TECH } from "@/lib/techStack";

// A button at the bottom of each tab that reveals its flow diagram and technologies.
export default function HowItsBuilt({ id }: { id: keyof typeof TECH }) {
  const [open, setOpen] = useState(false);
  const info = TECH[id];

  return (
    <section className="mt-16 border-t border-zinc-200 pt-8">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-2 rounded-full border border-zinc-300 bg-white px-4 py-2 text-sm font-semibold text-zinc-700 shadow-sm transition hover:border-amber-500 hover:text-amber-700"
      >
        <span aria-hidden>⚙️</span> How it&apos;s built
        <span aria-hidden className={`transition ${open ? "rotate-180" : ""}`}>
          ▾
        </span>
      </button>

      {open && (
        <div className="mt-6 space-y-8 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
          <p className="text-zinc-600">{info.summary}</p>

          <div>
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-zinc-500">Flow</h3>
            <ol className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-stretch">
              {info.flow.map((step, i) => (
                <li key={step.label} className="flex flex-col items-stretch md:flex-row md:items-center">
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 md:max-w-44">
                    <p className="text-sm font-semibold text-amber-900">
                      <span className="mr-1 text-amber-600">{i + 1}.</span>
                      {step.label}
                    </p>
                    <p className="text-xs text-amber-800/80">{step.detail}</p>
                  </div>
                  {i < info.flow.length - 1 && (
                    <span aria-hidden className="self-center px-2 text-lg text-amber-500">
                      <span className="md:hidden">↓</span>
                      <span className="hidden md:inline">→</span>
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {info.tech.map((g) => (
              <div key={g.group}>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">{g.group}</h3>
                <ul className="flex flex-wrap gap-1.5">
                  {g.items.map((item) => (
                    <li key={item} className="rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-700">
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">Key ideas</h3>
            <ul className="list-disc space-y-1 pl-5 text-sm text-zinc-600">
              {info.ideas.map((idea) => (
                <li key={idea}>{idea}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}
