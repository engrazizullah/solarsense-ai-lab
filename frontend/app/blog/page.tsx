import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/ui";
import { getAllPosts } from "@/lib/blog";
import HowItsBuilt from "@/components/HowItsBuilt";

export const metadata: Metadata = {
  title: "Solar guides & safety · SolarSense AI Lab",
  description: "Plain-language guides on solar earthing, batteries, panel cleaning and estimating your output.",
};

export default function BlogPage() {
  const posts = getAllPosts();

  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <PageHeader
        eyebrow="Blog"
        title="Solar guides & safety"
        description="Practical, plain-language guides for Pakistani homes, written by an electrical engineer."
      />

      <div className="grid gap-6 sm:grid-cols-2">
        {posts.map((p) => (
          <Link
            key={p.slug}
            href={`/blog/${p.slug}`}
            className="group flex flex-col rounded-2xl border border-zinc-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:border-amber-400 hover:shadow-md"
          >
            <div className="grid h-36 place-items-center rounded-t-2xl bg-linear-to-br from-amber-100 via-orange-50 to-white text-6xl">
              {p.emoji}
            </div>
            <div className="flex flex-1 flex-col gap-2 p-6">
              <p className="text-xs font-semibold uppercase tracking-wider text-amber-600">
                {p.category} · {p.readMinutes} min read
              </p>
              <h2 className="text-xl font-semibold leading-snug group-hover:text-amber-700">{p.title}</h2>
              <p className="text-sm text-zinc-600">{p.description}</p>
              <span className="mt-auto pt-2 text-sm font-medium text-amber-700">Read guide →</span>
            </div>
          </Link>
        ))}
      </div>
      <HowItsBuilt id="blog" />
    </main>
  );
}
