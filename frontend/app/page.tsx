import Link from "next/link";

import ForecastStrip from "@/components/ForecastStrip";
import { getAllPosts } from "@/lib/blog";
import HowItsBuilt from "@/components/HowItsBuilt";

const TOOLS = [
  {
    href: "/forecast",
    icon: "📈",
    title: "Solar Forecast",
    text: "Tomorrow’s sunlight for your city, from a model trained on 3 years of weather data.",
  },
  {
    href: "/solar",
    icon: "☀️",
    title: "Solar Planner",
    text: "List your appliances and get the panels, inverter and backup battery you need, from real city sunlight.",
  },
  {
    href: "/panel-doctor",
    icon: "📷",
    title: "Panel Doctor",
    text: "Upload a photo of a panel: deep learning spots dust, bird droppings, snow or damage.",
  },
  {
    href: "/battery",
    icon: "🔋",
    title: "Battery Calculator",
    text: "Find the right backup size for lithium (LiFePO4), lead-acid or sodium-ion batteries.",
  },
  {
    href: "/data-pipeline",
    icon: "🌤",
    title: "Weather Data",
    text: "Daily sunlight, temperature and rain for 5 cities, updated automatically every morning.",
  },
  {
    href: "/python-core",
    icon: "🧾",
    title: "Data Check",
    text: "Upload your inverter’s CSV export and instantly see gaps, errors and duplicates.",
  },
  {
    href: "/patterns",
    icon: "🧭",
    title: "Usage Patterns",
    text: "Machine learning finds the kinds of solar days each city gets, month by month.",
  },
  {
    href: "/dsa",
    icon: "🧮",
    title: "DSA Engine",
    text: "Classic algorithms on real sunlight: sunniest days, best stretches, streaks, with timings.",
  },
];

const SOON = ["🏷 Fair Price Check"];

const STEPS = [
  { n: "01", title: "Collect", text: "Weather for 5 cities is fetched every morning at 06:30." },
  { n: "02", title: "Store", text: "Saved in PostgreSQL, with no duplicates even if a job re-runs." },
  { n: "03", title: "Predict", text: "A tested model forecasts tomorrow and is checked against a baseline." },
  { n: "04", title: "Serve", text: "A fast API powers this website and every tool on it." },
];

export default function Home() {
  const posts = getAllPosts().slice(0, 3);

  return (
    <main>
      <section className="relative overflow-hidden">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-48 left-1/2 h-130 w-225 -translate-x-1/2 rounded-full bg-amber-400/25 blur-3xl"
        />
        <div className="relative mx-auto max-w-6xl px-6 pt-20 pb-16 text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-amber-300/70 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800">
            ☀ Built for Pakistani homes
          </span>
          <h1 className="mx-auto mt-6 max-w-3xl text-4xl font-bold tracking-tight sm:text-6xl">
            Make every{" "}
            <span className="bg-linear-to-r from-amber-500 to-orange-600 bg-clip-text text-transparent">
              sunny day
            </span>{" "}
            count
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg text-zinc-600">
            Forecast tomorrow’s sunlight, size your battery backup and learn how to run a safe solar system,
            powered by real weather data and machine learning.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link
              href="/forecast"
              className="rounded-full bg-zinc-900 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-zinc-700"
            >
              See tomorrow’s sun →
            </Link>
            <Link
              href="/battery"
              className="rounded-full border border-zinc-300 bg-white px-6 py-3 text-sm font-semibold transition hover:border-amber-500 hover:text-amber-700"
            >
              Size a battery
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl space-y-4 px-6">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="text-2xl font-bold tracking-tight">Tomorrow’s sunlight</h2>
          <Link href="/forecast" className="text-sm font-medium text-amber-700 hover:underline">
            How accurate is this? →
          </Link>
        </div>
        <ForecastStrip />
      </section>

      <section className="mx-auto mt-20 max-w-6xl space-y-6 px-6">
        <h2 className="text-2xl font-bold tracking-tight">Tools</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {[
            {
              href: "/ask",
              icon: "💬",
              title: "Ask Solar",
              tag: "RAG",
              text: "Questions answered from our guides, with sources shown.",
            },
            {
              href: "/advisor",
              icon: "🤖",
              title: "Solar Advisor",
              tag: "AI agent",
              text: "Describe your home; the agent sizes batteries, checks forecasts and shows its steps.",
            },
          ].map((f) => (
            <Link
              key={f.href}
              href={f.href}
              className="group flex gap-4 rounded-2xl bg-linear-to-br from-zinc-900 to-zinc-800 p-6 text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
            >
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-linear-to-br from-amber-400 to-orange-500 text-2xl">
                {f.icon}
              </span>
              <span className="space-y-1">
                <span className="block font-semibold">
                  {f.title} → <span className="ml-1 rounded-full bg-white/15 px-2 py-0.5 text-xs">{f.tag}</span>
                </span>
                <span className="block text-sm text-zinc-300">{f.text}</span>
              </span>
            </Link>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {TOOLS.map((t) => (
            <Link
              key={t.href}
              href={t.href}
              className="group flex gap-4 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-amber-400 hover:shadow-md"
            >
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-amber-50 text-2xl">
                {t.icon}
              </span>
              <span className="space-y-1">
                <span className="block font-semibold group-hover:text-amber-700">{t.title} →</span>
                <span className="block text-sm text-zinc-600">{t.text}</span>
              </span>
            </Link>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm text-zinc-500">
          <span>Coming soon:</span>
          {SOON.map((s) => (
            <span key={s} className="rounded-full border border-dashed border-zinc-300 px-3 py-1">
              {s}
            </span>
          ))}
        </div>
      </section>

      <section className="mx-auto mt-20 max-w-6xl space-y-6 px-6">
        <h2 className="text-2xl font-bold tracking-tight">How it works</h2>
        <div className="grid gap-4 sm:grid-cols-4">
          {STEPS.map((s) => (
            <div key={s.n} className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-zinc-200">
              <p className="text-sm font-bold text-amber-600">{s.n}</p>
              <p className="mt-2 font-semibold">{s.title}</p>
              <p className="mt-1 text-sm text-zinc-600">{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto mt-20 max-w-6xl space-y-6 px-6">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="text-2xl font-bold tracking-tight">Solar guides & safety</h2>
          <Link href="/blog" className="text-sm font-medium text-amber-700 hover:underline">
            All guides →
          </Link>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          {posts.map((p) => (
            <Link
              key={p.slug}
              href={`/blog/${p.slug}`}
              className="group rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-amber-400 hover:shadow-md"
            >
              <span className="text-3xl">{p.emoji}</span>
              <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-amber-600">{p.category}</p>
              <p className="mt-1 font-semibold leading-snug group-hover:text-amber-700">{p.title}</p>
              <p className="mt-2 text-sm text-zinc-500">{p.readMinutes} min read</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="mx-auto mt-20 max-w-6xl px-6">
        <div className="flex flex-col items-start justify-between gap-6 rounded-3xl bg-linear-to-br from-amber-400 to-orange-500 p-8 text-white sm:flex-row sm:items-center sm:p-10">
          <div className="space-y-2">
            <h2 className="text-2xl font-bold">Solar is safe when it is done right</h2>
            <p className="max-w-xl text-white/90">
              Start with our earthing guide: what must be earthed, how a good earth pit works and the warning signs
              to watch for.
            </p>
          </div>
          <Link
            href="/blog/solar-earthing-safety"
            className="rounded-full bg-white px-6 py-3 text-sm font-semibold text-orange-600 shadow-sm transition hover:bg-orange-50"
          >
            Read the earthing guide →
          </Link>
        </div>
      </section>
      <div className="mx-auto max-w-6xl px-6 pb-16">
        <HowItsBuilt id="home" />
      </div>
    </main>
  );
}
