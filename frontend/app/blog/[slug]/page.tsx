import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { getAllPosts, getAllSlugs, getPost } from "@/lib/blog";

export function generateStaticParams() {
  return getAllSlugs().map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/blog/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const post = getPost(slug);
  return post ? { title: `${post.title} · SolarSense AI Lab`, description: post.description } : {};
}

export default async function PostPage({ params }: PageProps<"/blog/[slug]">) {
  const { slug } = await params;
  const post = getPost(slug);
  if (!post) notFound();

  const others = getAllPosts().filter((p) => p.slug !== slug).slice(0, 3);

  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <Link href="/blog" className="text-sm font-medium text-amber-700 hover:underline">
        ← All guides
      </Link>

      <header className="mt-6 space-y-4 border-b border-zinc-200 pb-8">
        <p className="text-sm font-semibold uppercase tracking-wider text-amber-600">
          {post.emoji} {post.category} · {post.readMinutes} min read
        </p>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{post.title}</h1>
        <p className="text-lg text-zinc-600">{post.description}</p>
        <p className="text-sm text-zinc-500">By Aziz Ullah, Electrical Engineer · {post.date}</p>
      </header>

      <article
        className="prose prose-zinc mt-8 max-w-none prose-headings:tracking-tight prose-a:text-amber-700 prose-blockquote:border-amber-400 prose-blockquote:bg-amber-50 prose-blockquote:py-1 prose-blockquote:not-italic prose-th:text-left"
        dangerouslySetInnerHTML={{ __html: post.html }}
      />

      <aside className="mt-12 rounded-2xl border border-amber-200 bg-amber-50 p-6">
        <p className="font-semibold">Have a question about your system?</p>
        <p className="mt-1 text-sm text-zinc-600">
          <strong>Ask Solar</strong>, our AI assistant, answers from these guides and shows its sources.
        </p>
        <Link
          href="/ask"
          className="mt-3 inline-block rounded-full bg-zinc-900 px-4 py-2 text-sm font-semibold text-white hover:bg-zinc-700"
        >
          Ask Solar →
        </Link>
      </aside>

      {others.length > 0 && (
        <section className="mt-12 space-y-4">
          <h2 className="text-xl font-semibold">More guides</h2>
          <ul className="space-y-3">
            {others.map((p) => (
              <li key={p.slug}>
                <Link
                  href={`/blog/${p.slug}`}
                  className="flex items-center gap-4 rounded-xl border border-zinc-200 bg-white p-4 transition hover:border-amber-400"
                >
                  <span className="text-2xl">{p.emoji}</span>
                  <span>
                    <span className="block font-medium">{p.title}</span>
                    <span className="block text-xs text-zinc-500">
                      {p.category} · {p.readMinutes} min read
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
