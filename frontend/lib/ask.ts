// Typed client for Ask Solar (mirrors backend/app/schemas/ask.py).

export type AskSource = {
  n: number;
  slug: string;
  title: string;
  heading: string;
  score: number;
  snippet: string;
};

export type AskResponse = { answer: string; sources: AskSource[] };

export async function askSolar(question: string): Promise<AskResponse> {
  const res = await fetch("/api/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    if ((res.status === 429 || res.status === 503) && typeof body?.detail === "string") {
      throw new Error(body.detail); // our own short, safe messages
    }
    if (res.status === 422) throw new Error("Please write a question between 3 and 500 characters.");
    throw new Error("Something went wrong. Please try again.");
  }
  return (await res.json()) as AskResponse;
}
