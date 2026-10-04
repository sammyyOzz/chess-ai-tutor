"""add user auth version for session revocation

Revision ID: a44e6cb82f1a
Revises: d2b9017c4a63
Create Date: 2026-10-04 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'a44e6cb82f1a'
down_revision: Union[str, Sequence[str], None] = 'd2b9017c4a63'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        'users',
        sa.Column('auth_version', sa.Integer(), server_default='0', nullable=False),
    )
    op.alter_column('users', 'auth_version', server_default=None)


def downgrade() -> None:
    op.drop_column('users', 'auth_version')