import Link from "next/link";
import type { ReactNode } from "react";

// Safe renderer for AI text: builds React elements, never injects HTML.
// Supports **bold**, bullet/numbered lists and internal /blog/... links.
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|\(?\/blog\/[a-z0-9-]+\)?)/g).map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={i}>{part.slice(2, -2)}</strong>;
    }
    const link = part.match(/^\(?(\/blog\/[a-z0-9-]+)\)?$/);
    if (link) {
      return (
        <Link key={i} href={link[1]} className="font-medium text-amber-700 underline">
          read the guide
        </Link>
      );
    }
    return part;
  });
}

export default function RichText({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let items: string[] = [];
  const flush = () => {
    if (items.length) {
      blocks.push(
        <ul key={`ul-${blocks.length}`} className="list-disc space-y-1 pl-5">
          {items.map((item, i) => (
            <li key={i}>{inline(item)}</li>
          ))}
        </ul>,
      );
      items = [];
    }
  };
  let rows: string[][] = [];
  const flushTable = () => {
    if (rows.length) {
      const [head, ...body] = rows;
      blocks.push(
        <div key={`t-${blocks.length}`} className="overflow-x-auto rounded-xl border border-zinc-200">
          <table className="w-full text-left text-sm">
            <thead className="bg-zinc-50 text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                {head.map((cell, i) => (
                  <th key={i} className="px-3 py-2 font-semibold">
                    {inline(cell)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {body.map((row, r) => (
                <tr key={r}>
                  {row.map((cell, i) => (
                    <td key={i} className="px-3 py-2 tabular-nums">
                      {inline(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      rows = [];
    }
  };
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (line.startsWith("|")) {
      flush();
      // Skip the |---|---| separator row; split the others into cells.
      if (!/^\|?[\s:|-]+\|?$/.test(line)) {
        rows.push(line.replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim()));
      }
      continue;
    }
    flushTable();
    const item = line.match(/^(?:[-*•]|\d+\.)\s+(.*)$/);
    if (item) {
      items.push(item[1]);
      continue;
    }
    flush();
    if (line) blocks.push(<p key={`p-${blocks.length}`}>{inline(line.replace(/^#+\s*/, ""))}</p>);
  }
  flush();
  flushTable();
  return <div className="space-y-3 leading-relaxed">{blocks}</div>;
}
