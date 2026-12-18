"""add beta_signup table

Producers who ask to join the beta from the pre-registration page, so the
team can pick its beta testers among them.

Revision ID: a3b8c5d1e2f4
Revises: e4c7a2f9b315
Create Date: 2026-12-09

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "a3b8c5d1e2f4"
down_revision: Union[str, None] = "e4c7a2f9b315"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "beta_signup",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("email", sa.String(length=320), nullable=False),
        sa.Column("daw", sa.String(length=32), nullable=False),
        sa.Column("level", sa.String(length=32), nullable=False),
        sa.Column("message", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("uq_beta_signup_email_lower", "beta_signup", [sa.text("lower(email)")], unique=True)


def downgrade() -> None:
    op.drop_index("uq_beta_signup_email_lower", table_name="beta_signup")
    op.drop_table("beta_signup")
