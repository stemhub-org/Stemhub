"""add branch.start_version_id and version.merged_version_id

Where a branch started, and the version an accepted proposal brought in: what
finding two branches' common version needs.

Revision ID: c5e8f0a2b4d7
Revises: b7d4e9a1c3f6
Create Date: 2026-12-22

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "c5e8f0a2b4d7"
down_revision: Union[str, None] = "b7d4e9a1c3f6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_LINKS = (
    ("branch", "start_version_id", "fk_branch_start_version"),
    ("version", "merged_version_id", "fk_version_merged_version"),
)


def upgrade() -> None:
    for table, column, constraint in _LINKS:
        op.add_column(table, sa.Column(column, sa.UUID(), nullable=True))
        op.create_foreign_key(constraint, table, "version", [column], ["id"], ondelete="SET NULL")


def downgrade() -> None:
    for table, column, constraint in reversed(_LINKS):
        op.drop_constraint(constraint, table, type_="foreignkey")
        op.drop_column(table, column)
