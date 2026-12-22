"""Index a branch's versions by date, to read its history page by page.

Revision ID: e1a4c7f0b3d6
Revises: d8f1a3c5e7b9
"""
from alembic import op

revision = "e1a4c7f0b3d6"
down_revision = "d8f1a3c5e7b9"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_index("ix_version_branch_id_created_at_id", "version", ["branch_id", "created_at", "id"])


def downgrade() -> None:
    op.drop_index("ix_version_branch_id_created_at_id", table_name="version")
