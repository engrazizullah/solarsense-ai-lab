"use client";

import { usePathname } from "next/navigation";

import Badge from "@/components/Badge";
import { findTab } from "@/lib/tabs";

// Shows the current tab's techniques (from lib/tabs.ts) under the page title.
export default function PageBadges() {
  const tab = findTab(usePathname());
  if (!tab) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5" aria-label="Techniques used on this page">
      {tab.badges.map((b) => (
        <Badge key={b}>{b}</Badge>
      ))}
    </div>
  );
}
