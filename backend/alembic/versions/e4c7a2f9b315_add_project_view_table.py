"""add project_view table

Views of public projects, at most one per viewer, project and day, so the
explore page can rank creators by how much they are looked at (#332).

Revision ID: e4c7a2f9b315
Revises: d6e7f8a9b0c1
Create Date: 2026-11-30

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "e4c7a2f9b315"
down_revision: Union[str, None] = "d6e7f8a9b0c1"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "project_view",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("project_id", sa.UUID(), nullable=False),
        sa.Column("viewer_id", sa.UUID(), nullable=False),
        sa.Column("viewed_on", sa.Date(), nullable=False),
        sa.Column("viewed_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["project_id"], ["project.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["viewer_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("project_id", "viewer_id", "viewed_on", name="uq_project_view_project_viewer_day"),
    )
    op.create_index("ix_project_view_viewed_at", "project_view", ["viewed_at"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_project_view_viewed_at", table_name="project_view")
    op.drop_table("project_view")
