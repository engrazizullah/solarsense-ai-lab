"""Split the Markdown guides into small, self-contained sections for RAG."""

import re
from dataclasses import dataclass
from pathlib import Path

FRONTMATTER = re.compile(r"^---\n(.*?)\n---\n(.*)$", re.DOTALL)
MAX_CHARS = 900  # small chunks = precise retrieval and short prompts


@dataclass(frozen=True)
class Chunk:
    slug: str
    title: str
    heading: str
    index: int
    content: str

    @property
    def embed_text(self) -> str:
        """Text we embed: the title and heading give each piece its context."""
        return f"{self.title} — {self.heading}\n{self.content}"


def parse_markdown(raw: str) -> tuple[dict[str, str], str]:
    match = FRONTMATTER.match(raw)
    if not match:
        raise ValueError("Missing frontmatter")
    fields = {}
    for line in match.group(1).splitlines():
        key, sep, value = line.partition(":")
        if sep:
            fields[key.strip()] = value.strip()
    return fields, match.group(2)


def split_sections(body: str) -> list[tuple[str, str]]:
    """Split on '## ' headings. Text before the first heading is the introduction."""
    sections: list[tuple[str, list[str]]] = [("Introduction", [])]
    for line in body.splitlines():
        if line.startswith("## "):
            sections.append((line[3:].strip(), []))
        else:
            sections[-1][1].append(line)
    result = []
    for heading, lines in sections:
        text = "\n".join(lines).strip()
        if text:
            result.append((heading, text))
    return result


def split_long(text: str, max_chars: int = MAX_CHARS) -> list[str]:
    """Keep paragraphs whole; start a new piece when the current one gets too long."""
    pieces: list[str] = []
    current = ""
    for para in (p.strip() for p in text.split("\n\n")):
        if not para:
            continue
        if current and len(current) + len(para) + 2 > max_chars:
            pieces.append(current)
            current = para
        else:
            current = f"{current}\n\n{para}" if current else para
    if current:
        pieces.append(current)
    return pieces


def chunk_post(slug: str, raw: str) -> list[Chunk]:
    fields, body = parse_markdown(raw)
    title = fields.get("title", slug)
    chunks = []
    for heading, text in split_sections(body):
        for piece in split_long(text):
            chunks.append(Chunk(slug, title, heading, len(chunks), piece))
    return chunks


def load_guides(blog_dir: Path) -> list[Chunk]:
    chunks = []
    for path in sorted(blog_dir.glob("*.md")):
        chunks.extend(chunk_post(path.stem, path.read_text(encoding="utf-8")))
    return chunks
