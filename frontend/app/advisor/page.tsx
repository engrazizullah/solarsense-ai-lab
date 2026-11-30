"use client";

import { useEffect, useRef, useState } from "react";

import RichText from "@/components/RichText";
import { PageHeader } from "@/components/ui";
import { type AdvisorResponse, type AgentStep, type ChatMessage, askAdvisor } from "@/lib/advisor";
import HowItsBuilt from "@/components/HowItsBuilt";

const TOOL_META: Record<string, { icon: string; label: string }> = {
  size_battery_bank: { icon: "🔋", label: "Sized a battery bank" },
  solar_forecast: { icon: "📈", label: "Checked the next-day forecast" },
  city_sunlight_stats: { icon: "🌤", label: "Looked up sunlight history" },
  estimate_solar_output: { icon: "⚡", label: "Estimated solar output" },
  search_solar_guides: { icon: "📚", label: "Searched the guides" },
};

const EXAMPLES = [
  "I live in Multan and run 3 fans, 6 LED bulbs and a fridge for 5 hours. What lithium battery do I need?",
  "Is tomorrow a good solar day in Lahore? How much will a 5 kW system make?",
  "Compare sunlight in Karachi and Islamabad over the last 90 days.",
  "My inverter shows PV isolation low. Is it dangerous?",
];

type Turn = { id: number; question: string; result?: AdvisorResponse; error?: string };

function formatArgs(args: Record<string, unknown>): string {
  return Object.entries(args)
    .map(([k, v]) => `${k.replace(/_/g, " ")}: ${String(v)}`)
    .join(" · ");
}

function Steps({ steps }: { steps: AgentStep[] }) {
  if (steps.length === 0) return null;
  return (
    <details className="group mt-4 rounded-xl border border-zinc-200 bg-zinc-50">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 p-3 text-sm">
        <span className="font-medium text-zinc-700">How I worked it out:</span>
        {steps.map((s, i) => (
          <span key={i} className="rounded-full bg-white px-2.5 py-0.5 text-xs shadow-sm ring-1 ring-zinc-200">
            {TOOL_META[s.tool]?.icon ?? "🛠"} {TOOL_META[s.tool]?.label ?? s.tool}
          </span>
        ))}
        <span className="ml-auto text-xs text-zinc-500 group-open:hidden">Show details</span>
      </summary>
      <ol className="space-y-3 border-t border-zinc-200 p-3 text-xs">
        {steps.map((s, i) => (
          <li key={i} className="space-y-1">
            <p className="font-semibold text-zinc-700">
              {i + 1}. <code className="rounded bg-white px-1 py-0.5 ring-1 ring-zinc-200">{s.tool}</code>{" "}
              <span className="font-normal text-zinc-500">{formatArgs(s.args)}</span>
            </p>
            <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg bg-white p-2 text-zinc-600 ring-1 ring-zinc-200">
              {s.result}
            </pre>
          </li>
        ))}
      </ol>
    </details>
  );
}

export default function AdvisorPage() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const nextId = useRef(0);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns]);

  async function send(text: string) {
    const question = text.trim();
    if (!question || busy) return;
    // Conversation memory: earlier questions and answers go with every request.
    const history: ChatMessage[] = turns.flatMap((t) =>
      t.result
        ? [
            { role: "user" as const, content: t.question },
            { role: "assistant" as const, content: t.result.answer },
          ]
        : [],
    );
    nextId.current += 1;
    const id = nextId.current;
    setTurns((t) => [...t, { id, question }]);
    setInput("");
    setBusy(true);
    try {
      const result = await askAdvisor([...history, { role: "user", content: question }]);
      setTurns((t) => t.map((turn) => (turn.id === id ? { ...turn, result } : turn)));
    } catch (err) {
      const error = err instanceof Error ? err.message : "Something went wrong.";
      setTurns((t) => t.map((turn) => (turn.id === id ? { ...turn, error } : turn)));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <PageHeader
        eyebrow="Solar Advisor · AI agent"
        title="Plan your solar system with an AI agent"
        description="Describe your home and city. The agent decides which tools to use (battery sizing, forecasts, sunlight data and our guides) and shows every step."
      />

      {turns.length === 0 && (
        <div className="space-y-3">
          <p className="text-sm font-medium text-zinc-500">Try one of these:</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {EXAMPLES.map((e) => (
              <button
                key={e}
                type="button"
                onClick={() => send(e)}
                className="rounded-2xl border border-zinc-200 bg-white p-4 text-left text-sm shadow-sm transition hover:border-amber-400 hover:bg-amber-50/50"
              >
                {e}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-8">
        {turns.map((turn) => (
          <section key={turn.id} className="space-y-4">
            <div className="flex justify-end">
              <p className="max-w-[85%] rounded-2xl rounded-br-md bg-zinc-900 px-4 py-3 text-white">{turn.question}</p>
            </div>
            <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
              <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-amber-700">
                <span className="grid h-6 w-6 place-items-center rounded-full bg-linear-to-br from-zinc-800 to-zinc-600 text-xs text-white">
                  🤖
                </span>
                Solar Advisor
              </p>
              {!turn.result && !turn.error && (
                <div className="space-y-2" aria-live="polite">
                  <p className="text-sm text-zinc-500">Thinking and calling tools…</p>
                  <div className="h-3 w-3/4 animate-pulse rounded bg-zinc-100" />
                  <div className="h-3 w-1/2 animate-pulse rounded bg-zinc-100" />
                </div>
              )}
              {turn.error && (
                <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
                  {turn.error}
                </p>
              )}
              {turn.result && (
                <>
                  <RichText text={turn.result.answer} />
                  <Steps steps={turn.result.steps} />
                </>
              )}
            </div>
          </section>
        ))}
        <div ref={bottomRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
        className="sticky bottom-4 mt-8 flex gap-2 rounded-2xl border border-zinc-200 bg-white p-2 shadow-lg"
      >
        <label htmlFor="advisor-input" className="sr-only">
          Your message
        </label>
        <input
          id="advisor-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          maxLength={2000}
          placeholder="e.g. 4 fans and a fridge for 6 hours in Karachi. What battery?"
          className="flex-1 rounded-xl px-3 py-2 outline-none placeholder:text-zinc-400"
        />
        {turns.length > 0 && (
          <button
            type="button"
            onClick={() => setTurns([])}
            disabled={busy}
            className="rounded-xl px-3 text-sm text-zinc-500 hover:text-zinc-900 disabled:opacity-40"
          >
            Clear
          </button>
        )}
        <button
          type="submit"
          disabled={busy || !input.trim()}
          className="rounded-xl bg-zinc-900 px-5 py-2 text-sm font-semibold text-white transition hover:bg-zinc-700 disabled:opacity-40"
        >
          {busy ? "…" : "Send"}
        </button>
      </form>
      <p className="mt-4 text-center text-xs text-zinc-500">
        Estimates only. For hands-on electrical work, always use a qualified electrician.
      </p>
      <HowItsBuilt id="advisor" />
    </main>
  );
}
