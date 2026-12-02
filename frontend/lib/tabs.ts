// One list of every tab: used by the nav menus, the page-header badges and the home cards.
// Badges name the main technique behind each tab, so visitors (and recruiters) see it at a glance.

export type Tab = {
  href: string;
  label: string;
  icon: string;
  badges: string[];
  blurb: string;
};

export type TabGroup = { label: string; tabs: Tab[] };

export const TAB_GROUPS: TabGroup[] = [
  {
    label: "AI Tools",
    tabs: [
      {
        href: "/ask",
        label: "Ask Solar",
        icon: "💬",
        badges: ["RAG", "LLM"],
        blurb: "Answers from our guides, with sources",
      },
      {
        href: "/advisor",
        label: "Solar Advisor",
        icon: "🤖",
        badges: ["LangGraph", "AI agent"],
        blurb: "Sizes batteries and checks forecasts, step by step",
      },
      {
        href: "/panel-doctor",
        label: "Panel Doctor",
        icon: "📷",
        badges: ["Deep learning", "Computer vision"],
        blurb: "Photo check: dust, droppings, snow or damage",
      },
    ],
  },
  {
    label: "Planning",
    tabs: [
      {
        href: "/solar",
        label: "Solar Planner",
        icon: "☀️",
        badges: ["Engineering", "SQL"],
        blurb: "Panels, inverter and battery from your appliances",
      },
      {
        href: "/battery",
        label: "Battery Calculator",
        icon: "🔋",
        badges: ["Calculator"],
        blurb: "Backup size for lithium, lead-acid or sodium-ion",
      },
      {
        href: "/forecast",
        label: "Solar Forecast",
        icon: "📈",
        badges: ["Supervised ML"],
        blurb: "Next-day sunlight from 3 years of weather data",
      },
    ],
  },
  {
    label: "Data & ML",
    tabs: [
      {
        href: "/data-pipeline",
        label: "Weather Data",
        icon: "🌤",
        badges: ["ETL pipeline"],
        blurb: "Daily weather for 5 cities, updated every morning",
      },
      {
        href: "/patterns",
        label: "Usage Patterns",
        icon: "🧭",
        badges: ["Unsupervised ML", "K-Means"],
        blurb: "The kinds of solar days each city gets",
      },
      {
        href: "/python-core",
        label: "Data Check",
        icon: "🧾",
        badges: ["Python"],
        blurb: "Quality report for an inverter CSV export",
      },
      {
        href: "/dsa",
        label: "DSA Engine",
        icon: "🧮",
        badges: ["Algorithms"],
        blurb: "Sunniest days, best stretches and streaks",
      },
    ],
  },
];

export const BLOG_TAB: Tab = {
  href: "/blog",
  label: "Blog",
  icon: "📚",
  badges: ["Domain knowledge"],
  blurb: "Solar guides and safety",
};

const ALL_TABS = [...TAB_GROUPS.flatMap((g) => g.tabs), BLOG_TAB];

export function findTab(pathname: string): Tab | undefined {
  return ALL_TABS.find((t) => pathname === t.href || pathname.startsWith(`${t.href}/`));
}
