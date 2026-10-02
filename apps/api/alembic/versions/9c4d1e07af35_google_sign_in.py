"""google sign in

Revision ID: 9c4d1e07af35
Revises: 22b3114d3b33
Create Date: 2026-08-26 13:05:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '9c4d1e07af35'
down_revision: Union[str, Sequence[str], None] = '22b3114d3b33'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    # An account created through Google has no password to hash.
    op.alter_column('users', 'hashed_password',
                    existing_type=sa.String(), nullable=True)
    op.add_column('users', sa.Column('google_sub', sa.String(), nullable=True))
    op.create_index(op.f('ix_users_google_sub'), 'users', ['google_sub'], unique=True)


def downgrade() -> None:
    """Downgrade schema.

    Note this fails if any Google-only account exists, since those rows have no
    password to restore. Delete them first if you really need to go back.
    """
    op.drop_index(op.f('ix_users_google_sub'), table_name='users')
    op.drop_column('users', 'google_sub')
    op.alter_column('users', 'hashed_password',
                    existing_type=sa.String(), nullable=False)
