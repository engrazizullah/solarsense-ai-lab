"""create doc_chunks (pgvector)

Revision ID: c7d2e9a41f10
Revises: b4a6705da6a8
Create Date: 2026-11-29 00:00:00

"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from pgvector.sqlalchemy import Vector

revision: str = "c7d2e9a41f10"
down_revision: Union[str, Sequence[str], None] = "b4a6705da6a8"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS vector")
    op.create_table(
        "doc_chunks",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("slug", sa.String(length=120), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("heading", sa.String(length=200), nullable=False),
        sa.Column("chunk_index", sa.Integer(), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("embedding", Vector(384), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("slug", "chunk_index", name="uq_doc_chunk"),
    )
    # No vector index yet: with ~40 chunks an exact scan is instant and 100% accurate.


def downgrade() -> None:
    op.drop_table("doc_chunks")
