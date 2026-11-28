// Typed client for the Solar Advisor agent (mirrors backend/app/schemas/advisor.py).

export type ChatMessage = { role: "user" | "assistant"; content: string };
export type AgentStep = { tool: string; args: Record<string, unknown>; result: string };
export type AdvisorResponse = { answer: string; steps: AgentStep[] };

export async function askAdvisor(messages: ChatMessage[]): Promise<AdvisorResponse> {
  const res = await fetch("/api/advisor", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages: messages.slice(-10) }), // short memory keeps requests small
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    if ((res.status === 429 || res.status === 503) && typeof body?.detail === "string") {
      throw new Error(body.detail);
    }
    if (res.status === 422) throw new Error("Please keep your message under 2,000 characters.");
    throw new Error("Something went wrong. Please try again.");
  }
  return (await res.json()) as AdvisorResponse;
}
