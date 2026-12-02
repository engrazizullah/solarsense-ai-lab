import Link from "next/link";

export default function Footer() {
  return (
    <footer className="mt-24 border-t border-zinc-200 dark:border-zinc-800">
      <div className="mx-auto grid max-w-6xl gap-8 px-6 py-10 text-sm sm:grid-cols-3">
        <div className="space-y-2">
          <p className="font-semibold">☀ SolarSense AI Lab</p>
          <p className="text-zinc-500">Home solar intelligence for Pakistan: forecasts, tools and safety guides.</p>
        </div>
        <div className="space-y-2">
          <p className="font-semibold">Tools</p>
          <ul className="space-y-1 text-zinc-500">
            <li><Link href="/forecast" className="hover:text-amber-600">Solar forecast</Link></li>
            <li><Link href="/ask" className="hover:text-amber-600">Ask Solar (AI)</Link></li>
            <li><Link href="/advisor" className="hover:text-amber-600">Solar Advisor (agent)</Link></li>
            <li><Link href="/solar" className="hover:text-amber-600">Solar planner</Link></li>
            <li><Link href="/panel-doctor" className="hover:text-amber-600">Panel Doctor (computer vision)</Link></li>
            <li><Link href="/battery" className="hover:text-amber-600">Battery calculator</Link></li>
            <li><Link href="/data-pipeline" className="hover:text-amber-600">Weather data</Link></li>
            <li><Link href="/patterns" className="hover:text-amber-600">Usage patterns (clustering)</Link></li>
            <li><Link href="/python-core" className="hover:text-amber-600">Data check</Link></li>
            <li><Link href="/dsa" className="hover:text-amber-600">DSA engine</Link></li>
          </ul>
        </div>
        <div className="space-y-2">
          <p className="font-semibold">Learn</p>
          <ul className="space-y-1 text-zinc-500">
            <li><Link href="/blog" className="hover:text-amber-600">Solar guides & safety</Link></li>
            <li>
              <a href="https://github.com/engrazizullah/solarsense-ai-lab" className="hover:text-amber-600">
                Source code on GitHub
              </a>
            </li>
            <li>
              Weather data:{" "}
              <a href="https://open-meteo.com/" className="underline hover:text-amber-600">
                Open-Meteo
              </a>{" "}
              (CC BY 4.0)
            </li>
          </ul>
        </div>
      </div>
      <p className="border-t border-zinc-200 py-4 text-center text-xs text-zinc-500 dark:border-zinc-800">
        © 2026 Aziz Ullah · Built with FastAPI, PostgreSQL and Next.js
      </p>
    </footer>
  );
}
