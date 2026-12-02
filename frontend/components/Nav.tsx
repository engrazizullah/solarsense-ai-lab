"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import Badge from "@/components/Badge";
import { BLOG_TAB, type Tab, TAB_GROUPS } from "@/lib/tabs";

export default function Nav() {
  const pathname = usePathname();
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const navRef = useRef<HTMLElement>(null);

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  const closeAll = () => {
    setOpenGroup(null);
    setMobileOpen(false);
  };

  // Close menus on Escape and on a click outside the nav (links close them on click).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenGroup(null);
    const onClick = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) setOpenGroup(null);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, []);

  const topClass = (active: boolean) =>
    `inline-flex items-center gap-1 whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-medium transition ${
      active ? "bg-amber-100 text-amber-800" : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
    }`;

  return (
    <header className="sticky top-0 z-50 border-b border-zinc-200/70 bg-white/85 backdrop-blur-md">
      <nav ref={navRef} className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-3">
        <Link href="/" onClick={closeAll} className="flex shrink-0 items-center gap-2 whitespace-nowrap font-semibold">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-linear-to-br from-amber-400 to-orange-500 text-white shadow-sm">
            ☀
          </span>
          <span>
            SolarSense <span className="text-amber-600">AI Lab</span>
          </span>
        </Link>

        {/* Desktop: grouped menus */}
        <div className="hidden items-center gap-1 lg:flex">
          {TAB_GROUPS.map((group) => {
            const open = openGroup === group.label;
            const active = group.tabs.some((t) => isActive(t.href));
            return (
              <div
                key={group.label}
                className="relative"
                onMouseEnter={() => setOpenGroup(group.label)}
                onMouseLeave={() => setOpenGroup(null)}
              >
                <button
                  type="button"
                  aria-expanded={open}
                  aria-haspopup="true"
                  onClick={() => setOpenGroup(open ? null : group.label)}
                  className={topClass(active)}
                >
                  {group.label}
                  <span aria-hidden className={`text-xs transition ${open ? "rotate-180" : ""}`}>
                    ▾
                  </span>
                </button>
                {open && (
                  // pt-2 keeps the hover area continuous between the button and the panel
                  <div className="absolute right-0 top-full w-96 pt-2">
                    <div className="space-y-1 rounded-2xl border border-zinc-200 bg-white p-2 shadow-lg">
                      {group.tabs.map((t) => (
                        <MenuItem key={t.href} tab={t} active={isActive(t.href)} onClick={closeAll} />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          <Link href={BLOG_TAB.href} onClick={closeAll} className={topClass(isActive(BLOG_TAB.href))}>
            {BLOG_TAB.label}
          </Link>
        </div>

        {/* Mobile: one button, grouped list */}
        <button
          type="button"
          className="rounded-lg p-2 text-xl lg:hidden"
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((o) => !o)}
        >
          {mobileOpen ? "✕" : "☰"}
        </button>
      </nav>

      {mobileOpen && (
        <div className="max-h-[calc(100vh-4rem)] space-y-5 overflow-y-auto border-t border-zinc-200 bg-white px-6 py-4 lg:hidden">
          {TAB_GROUPS.map((group) => (
            <div key={group.label}>
              <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wider text-zinc-400">{group.label}</p>
              {group.tabs.map((t) => (
                <MenuItem key={t.href} tab={t} active={isActive(t.href)} onClick={closeAll} />
              ))}
            </div>
          ))}
          <MenuItem tab={BLOG_TAB} active={isActive(BLOG_TAB.href)} onClick={closeAll} />
        </div>
      )}
    </header>
  );
}

function MenuItem({ tab, active, onClick }: { tab: Tab; active: boolean; onClick: () => void }) {
  return (
    <Link
      href={tab.href}
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={`flex gap-3 rounded-xl px-3 py-2.5 transition ${active ? "bg-amber-50" : "hover:bg-zinc-50"}`}
    >
      <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-amber-50 text-lg">
        {tab.icon}
      </span>
      <span className="min-w-0 space-y-1">
        <span className="flex flex-wrap items-center gap-1.5">
          <span className={`text-sm font-semibold ${active ? "text-amber-800" : "text-zinc-900"}`}>{tab.label}</span>
          {tab.badges.map((b) => (
            <Badge key={b}>{b}</Badge>
          ))}
        </span>
        <span className="block text-xs text-zinc-500">{tab.blurb}</span>
      </span>
    </Link>
  );
}
