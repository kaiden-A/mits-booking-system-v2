"""add legacy v1 ids for data migration

Revision ID: 0006
Revises: 0005
Create Date: 2026-12-27

"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0006"
down_revision: Union[str, None] = "0005"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("users", sa.Column("legacy_v1_id", sa.Text(), nullable=True))
    op.add_column("venues", sa.Column("legacy_v1_id", sa.Text(), nullable=True))
    op.add_column("reservations", sa.Column("legacy_v1_id", sa.Text(), nullable=True))

    # Unique indexes allow multiple NULLs, so existing v2 rows are untouched.
    op.create_index("uq_users_legacy_v1_id", "users", ["legacy_v1_id"], unique=True)
    op.create_index("uq_venues_legacy_v1_id", "venues", ["legacy_v1_id"], unique=True)
    op.create_index("uq_reservations_legacy_v1_id", "reservations", ["legacy_v1_id"], unique=True)


def downgrade() -> None:
    op.drop_index("uq_reservations_legacy_v1_id", table_name="reservations")
    op.drop_index("uq_venues_legacy_v1_id", table_name="venues")
    op.drop_index("uq_users_legacy_v1_id", table_name="users")
    op.drop_column("reservations", "legacy_v1_id")
    op.drop_column("venues", "legacy_v1_id")
    op.drop_column("users", "legacy_v1_id")
