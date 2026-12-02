import type { ReactNode } from "react";

// Small label naming the technique behind a tab (RAG, LLM, LangGraph ...).
export default function Badge({ children, tone = "light" }: { children: ReactNode; tone?: "light" | "dark" }) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold leading-4 ${
        tone === "dark" ? "bg-white/15 text-white" : "bg-amber-100 text-amber-800"
      }`}
    >
      {children}
    </span>
  );
}
