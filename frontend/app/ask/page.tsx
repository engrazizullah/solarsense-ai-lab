"use client";

import Link from "next/link";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { PageHeader } from "@/components/ui";
import { type AskResponse, askSolar } from "@/lib/ask";
import HowItsBuilt from "@/components/HowItsBuilt";

const EXAMPLES = [
  "What earth resistance should my earth pit have?",
  "How much of a lead-acid battery can I actually use?",
  "Can I wash my panels with a pressure washer?",
  "How many units will a 10 kW system make in a month?",
];

type Turn = {
  id: number;
  question: string;
  result?: AskResponse;
  error?: string;
};

const CITATION = /\[(\d+(?:\s*,\s*\d+)*)\]/g;

// Render the model's text safely as React elements (never as raw HTML):
// **bold** becomes <strong>, and [1] or [1, 2] become small source badges.
function inline(text: string, turnId: number): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|\[\d+(?:\s*,\s*\d+)*\])/g).map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={i}>{part.slice(2, -2)}</strong>;
    }
    const cite = part.match(/^\[(\d+(?:\s*,\s*\d+)*)\]$/);
    if (cite) {
      return cite[1].split(/\s*,\s*/).map((n) => (
        <a
          key={`${i}-${n}`}
          href={`#src-${turnId}-${n}`}
          className="mx-0.5 inline-grid h-5 min-w-5 place-items-center rounded-full bg-amber-100 px-1 align-text-top text-xs font-semibold text-amber-800 hover:bg-amber-200"
        >
          {n}
        </a>
      ));
    }
    return part;
  });
}

function Answer({ text, turnId }: { text: string; turnId: number }) {
  const blocks: ReactNode[] = [];
  let bullets: string[] = [];
  const flush = () => {
    if (bullets.length) {
      blocks.push(
        <ul key={`ul-${blocks.length}`} className="list-disc space-y-1 pl-5">
          {bullets.map((b, i) => (
            <li key={i}>{inline(b, turnId)}</li>
          ))}
        </ul>,
      );
      bullets = [];
    }
  };
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    const bullet = line.match(/^(?:[-*•]|\d+\.)\s+(.*)$/);
    if (bullet) {
      bullets.push(bullet[1]);
      continue;
    }
    flush();
    if (line) blocks.push(<p key={`p-${blocks.length}`}>{inline(line, turnId)}</p>);
  }
  flush();
  return <div className="space-y-3 leading-relaxed">{blocks}</div>;
}

function citedNumbers(text: string): Set<number> {
  const found = new Set<number>();
  for (const m of text.matchAll(CITATION)) m[1].split(/\s*,\s*/).forEach((n) => found.add(Number(n)));
  return found;
}

export default function AskPage() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const nextId = useRef(0); // stable, increasing ids for each question

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns]);

  async function ask(text: string) {
    const q = text.trim();
    if (q.length < 3 || busy) return;
    nextId.current += 1;
    const id = nextId.current;
    setTurns((t) => [...t, { id, question: q }]);
    setQuestion("");
    setBusy(true);
    try {
      const result = await askSolar(q);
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
        eyebrow="Ask Solar · AI assistant"
        title="Ask about your solar system"
        description="Answers come only from our safety and how-to guides, with the sources shown. If the guides don’t cover it, Ask Solar says so instead of guessing."
      />

      {turns.length === 0 && (
        <div className="space-y-3">
          <p className="text-sm font-medium text-zinc-500">Try one of these:</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {EXAMPLES.map((e) => (
              <button
                key={e}
                type="button"
                onClick={() => ask(e)}
                className="rounded-2xl border border-zinc-200 bg-white p-4 text-left text-sm shadow-sm transition hover:border-amber-400 hover:bg-amber-50/50"
              >
                {e}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-8">
        {turns.map((turn) => {
          const cited = turn.result ? citedNumbers(turn.result.answer) : new Set<number>();
          return (
            <section key={turn.id} className="space-y-4">
              <div className="flex justify-end">
                <p className="max-w-[85%] rounded-2xl rounded-br-md bg-zinc-900 px-4 py-3 text-white">{turn.question}</p>
              </div>

              <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
                <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-amber-700">
                  <span className="grid h-6 w-6 place-items-center rounded-full bg-linear-to-br from-amber-400 to-orange-500 text-xs text-white">
                    ☀
                  </span>
                  Ask Solar
                </p>

                {!turn.result && !turn.error && (
                  <div className="space-y-2" aria-live="polite">
                    <p className="text-sm text-zinc-500">Searching the guides…</p>
                    <div className="h-3 w-3/4 animate-pulse rounded bg-zinc-100" />
                    <div className="h-3 w-1/2 animate-pulse rounded bg-zinc-100" />
                  </div>
                )}

                {turn.error && (
                  <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
                    {turn.error}
                  </p>
                )}

                {turn.result && <Answer text={turn.result.answer} turnId={turn.id} />}

                {turn.result && turn.result.sources.length > 0 && (
                  <div className="mt-5 space-y-2 border-t border-zinc-100 pt-4">
                    <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Sources</p>
                    {turn.result.sources.map((s) => (
                      <Link
                        key={s.n}
                        id={`src-${turn.id}-${s.n}`}
                        href={`/blog/${s.slug}`}
                        className={`block rounded-xl border p-3 transition hover:border-amber-400 ${
                          cited.has(s.n) ? "border-amber-200 bg-amber-50/60" : "border-zinc-200 opacity-75"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3 text-sm">
                          <span className="font-medium">
                            <span className="mr-2 inline-grid h-5 min-w-5 place-items-center rounded-full bg-amber-100 px-1 text-xs font-semibold text-amber-800">
                              {s.n}
                            </span>
                            {s.title} · {s.heading}
                          </span>
                          <span className="shrink-0 text-xs text-zinc-500" title="How closely this section matches your question">
                            {Math.round(s.score * 100)}% match
                          </span>
                        </div>
                        <p className="mt-1 line-clamp-2 text-xs text-zinc-500">
                          {s.snippet.replace(/\*\*/g, "").replace(/^\s*[-\d.]+\s/gm, "")}
                        </p>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </section>
          );
        })}
        <div ref={bottomRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(question);
        }}
        className="sticky bottom-4 mt-8 flex gap-2 rounded-2xl border border-zinc-200 bg-white p-2 shadow-lg"
      >
        <label htmlFor="question" className="sr-only">
          Your question
        </label>
        <input
          id="question"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          maxLength={500}
          placeholder="e.g. Why does my inverter say PV isolation low?"
          className="flex-1 rounded-xl px-3 py-2 outline-none placeholder:text-zinc-400"
        />
        <button
          type="submit"
          disabled={busy || question.trim().length < 3}
          className="rounded-xl bg-linear-to-br from-amber-500 to-orange-500 px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:opacity-90 disabled:opacity-40"
        >
          {busy ? "…" : "Ask"}
        </button>
      </form>

      <p className="mt-4 text-center text-xs text-zinc-500">
        AI answers can be wrong. For hands-on electrical work, always use a qualified electrician.
      </p>
      <HowItsBuilt id="ask" />
    </main>
  );
}
