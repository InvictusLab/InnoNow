"""Add an optional locale preference to users."""

import sqlalchemy as sa
from alembic import op

revision = "a934e72d0821"
down_revision = "fe56fa70289e"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("user", sa.Column("locale", sa.String(length=255), nullable=True))


def downgrade() -> None:
    op.drop_column("user", "locale")
