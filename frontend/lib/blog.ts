// Blog posts live as Markdown files in content/blog. The same files are later
// used by the "Ask Solar" RAG pipeline, so there is one source of truth.
import fs from "node:fs";
import path from "node:path";

import { marked } from "marked";

const BLOG_DIR = path.join(process.cwd(), "content", "blog");

export type PostMeta = {
  slug: string;
  title: string;
  description: string;
  date: string;
  category: string;
  emoji: string;
  readMinutes: number;
};

export type Post = PostMeta & { html: string };

function parseFile(slug: string): { meta: PostMeta; body: string } {
  const raw = fs.readFileSync(path.join(BLOG_DIR, `${slug}.md`), "utf-8");
  const match = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!match) throw new Error(`Missing frontmatter in ${slug}.md`);

  const fields: Record<string, string> = {};
  for (const line of match[1].split("\n")) {
    const i = line.indexOf(":");
    if (i > 0) fields[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  const body = match[2];
  const words = body.split(/\s+/).filter(Boolean).length;

  return {
    meta: {
      slug,
      title: fields.title ?? slug,
      description: fields.description ?? "",
      date: fields.date ?? "",
      category: fields.category ?? "Guide",
      emoji: fields.emoji ?? "☀️",
      readMinutes: Math.max(1, Math.round(words / 200)),
    },
    body,
  };
}

export function getAllSlugs(): string[] {
  return fs
    .readdirSync(BLOG_DIR)
    .filter((f) => f.endsWith(".md"))
    .map((f) => f.replace(/\.md$/, ""));
}

export function getAllPosts(): PostMeta[] {
  return getAllSlugs()
    .map((slug) => parseFile(slug).meta)
    .sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));
}

export function getPost(slug: string): Post | null {
  // Only known slugs are allowed: this blocks path tricks like "../../.env".
  if (!getAllSlugs().includes(slug)) return null;
  const { meta, body } = parseFile(slug);
  // Content is our own Markdown from the repo (trusted), rendered at build time.
  return { ...meta, html: marked.parse(body, { async: false }) };
}
