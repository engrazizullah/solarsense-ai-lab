"""Guide sections with their embeddings, used by Ask Solar (RAG)."""

from pgvector.sqlalchemy import Vector
from sqlalchemy import String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base

EMBEDDING_DIM = 384  # size of BAAI/bge-small-en-v1.5 vectors


class DocChunk(Base):
    __tablename__ = "doc_chunks"
    __table_args__ = (UniqueConstraint("slug", "chunk_index", name="uq_doc_chunk"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(120))
    title: Mapped[str] = mapped_column(String(200))
    heading: Mapped[str] = mapped_column(String(200))
    chunk_index: Mapped[int]
    content: Mapped[str] = mapped_column(Text)
    embedding: Mapped[list[float]] = mapped_column(Vector(EMBEDDING_DIM))
