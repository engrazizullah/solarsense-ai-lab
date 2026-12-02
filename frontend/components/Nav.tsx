"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

const LINKS = [
  { href: "/forecast", label: "Forecast" },
  { href: "/ask", label: "Ask Solar ✨" },
  { href: "/advisor", label: "Advisor 🤖" },
  { href: "/solar", label: "Solar Plan" },
  { href: "/panel-doctor", label: "Panel Doctor 📷" },
  { href: "/battery", label: "Battery" },
  { href: "/data-pipeline", label: "Weather" },
  { href: "/patterns", label: "Patterns" },
  { href: "/python-core", label: "Data Check" },
  { href: "/dsa", label: "DSA" },
  { href: "/blog", label: "Blog" },
];

export default function Nav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  const linkClass = (href: string) =>
    `rounded-full px-3 py-1.5 text-sm transition ${
      isActive(href)
        ? "bg-amber-100 font-medium text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"
        : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
    }`;

  return (
    <header className="sticky top-0 z-50 border-b border-zinc-200/70 bg-white/80 backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/80">
      <nav className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3">
        <Link href="/" className="flex items-center gap-2 font-semibold" onClick={() => setOpen(false)}>
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-linear-to-br from-amber-400 to-orange-500 text-white shadow-sm">
            ☀
          </span>
          <span>
            SolarSense <span className="text-amber-600 dark:text-amber-400">AI Lab</span>
          </span>
        </Link>

        <div className="hidden items-center gap-1 xl:flex">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className={linkClass(l.href)}>
              {l.label}
            </Link>
          ))}
        </div>

        <button
          type="button"
          className="rounded-lg p-2 text-xl xl:hidden"
          aria-label="Open menu"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? "✕" : "☰"}
        </button>
      </nav>

      {open && (
        <div className="flex flex-col gap-1 border-t border-zinc-200 px-6 py-3 xl:hidden dark:border-zinc-800">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className={linkClass(l.href)} onClick={() => setOpen(false)}>
              {l.label}
            </Link>
          ))}
        </div>
      )}
    </header>
  );
}
