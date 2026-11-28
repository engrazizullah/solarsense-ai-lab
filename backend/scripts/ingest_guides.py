"""Index the blog guides for Ask Solar: chunk -> embed -> store in pgvector.

Run from backend/:  uv run python -m scripts.ingest_guides
"""

from collections import Counter
from pathlib import Path

from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.db.session import get_engine
from app.models.doc_chunk import DocChunk
from app.services.chunker import load_guides
from app.services.embeddings import get_embedder

BLOG_DIR = Path(__file__).resolve().parents[2] / "frontend" / "content" / "blog"


def main() -> None:
    chunks = load_guides(BLOG_DIR)
    vectors = get_embedder().embed([c.embed_text for c in chunks])

    # Full rebuild inside one transaction: re-running never duplicates rows,
    # and if anything fails the old index stays untouched.
    with Session(get_engine()) as session, session.begin():
        session.execute(delete(DocChunk))
        session.add_all(
            DocChunk(
                slug=c.slug,
                title=c.title,
                heading=c.heading,
                chunk_index=c.index,
                content=c.content,
                embedding=v,
            )
            for c, v in zip(chunks, vectors, strict=True)
        )

    per_guide = Counter(c.slug for c in chunks)
    for slug, count in sorted(per_guide.items()):
        print(f"{slug:32} {count} chunks")
    print(f"Indexed {len(chunks)} chunks from {len(per_guide)} guides")


if __name__ == "__main__":
    main()
