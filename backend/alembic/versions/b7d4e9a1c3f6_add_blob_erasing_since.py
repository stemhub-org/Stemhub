"""add blob.erasing_since

Set before a blob's file is erased from storage. If that is cut short, the file
may already be gone although the row is still there: a save must not rely on it.

Revision ID: b7d4e9a1c3f6
Revises: a3b8c5d1e2f4
Create Date: 2026-12-22

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "b7d4e9a1c3f6"
down_revision: Union[str, None] = "a3b8c5d1e2f4"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("blob", sa.Column("erasing_since", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    op.drop_column("blob", "erasing_since")
