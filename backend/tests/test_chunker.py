from pathlib import Path

from app.services.chunker import MAX_CHARS, chunk_post, load_guides, split_long

BLOG_DIR = Path(__file__).resolve().parents[2] / "frontend" / "content" / "blog"

SAMPLE = """---
title: Test guide: earthing
date: 2026-11-29
---

Intro paragraph.

## First topic

Alpha text.

## Second topic

Beta text.
"""


def test_splits_on_headings_and_keeps_title_with_colon():
    chunks = chunk_post("test", SAMPLE)
    assert [c.heading for c in chunks] == [
        "Introduction",
        "First topic",
        "Second topic",
    ]
    assert chunks[0].title == "Test guide: earthing"
    assert [c.index for c in chunks] == [0, 1, 2]
    assert "First topic" in chunks[1].embed_text  # heading gives context to the vector


def test_long_text_is_split_on_paragraphs():
    text = "\n\n".join(f"Paragraph {i} " + "x" * 300 for i in range(6))
    pieces = split_long(text)
    assert len(pieces) > 1
    assert all(len(p) <= MAX_CHARS for p in pieces)
    assert "".join(pieces).count("Paragraph") == 6  # nothing lost


def test_real_guides_load():
    chunks = load_guides(BLOG_DIR)
    assert len({c.slug for c in chunks}) >= 4
    assert all(c.content.strip() for c in chunks)
