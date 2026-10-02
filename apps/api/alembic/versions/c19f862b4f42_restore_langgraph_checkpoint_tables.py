"""restore langgraph checkpoint tables

Revision ID: c19f862b4f42
Revises: b9886232b4a3
Create Date: 2026-10-02 11:40:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


# revision identifiers, used by Alembic.
revision: str = 'c19f862b4f42'
down_revision: Union[str, Sequence[str], None] = 'b9886232b4a3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        'checkpoint_migrations',
        sa.Column('v', sa.INTEGER(), nullable=False),
        sa.PrimaryKeyConstraint('v', name=op.f('checkpoint_migrations_pkey'))
    )
    op.create_table(
        'checkpoint_blobs',
        sa.Column('thread_id', sa.TEXT(), nullable=False),
        sa.Column('checkpoint_ns', sa.TEXT(), server_default=sa.text("''::text"), nullable=False),
        sa.Column('channel', sa.TEXT(), nullable=False),
        sa.Column('version', sa.TEXT(), nullable=False),
        sa.Column('type', sa.TEXT(), nullable=False),
        sa.Column('blob', postgresql.BYTEA(), nullable=True),
        sa.PrimaryKeyConstraint('thread_id', 'checkpoint_ns', 'channel', 'version', name=op.f('checkpoint_blobs_pkey'))
    )
    op.create_index(op.f('checkpoint_blobs_thread_id_idx'), 'checkpoint_blobs', ['thread_id'], unique=False)

    op.create_table(
        'checkpoints',
        sa.Column('thread_id', sa.TEXT(), nullable=False),
        sa.Column('checkpoint_ns', sa.TEXT(), server_default=sa.text("''::text"), nullable=False),
        sa.Column('checkpoint_id', sa.TEXT(), nullable=False),
        sa.Column('parent_checkpoint_id', sa.TEXT(), nullable=True),
        sa.Column('type', sa.TEXT(), nullable=True),
        sa.Column('checkpoint', postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column('metadata', postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'{}'::jsonb"), nullable=False),
        sa.PrimaryKeyConstraint('thread_id', 'checkpoint_ns', 'checkpoint_id', name=op.f('checkpoints_pkey'))
    )
    op.create_index(op.f('checkpoints_thread_id_idx'), 'checkpoints', ['thread_id'], unique=False)

    op.create_table(
        'checkpoint_writes',
        sa.Column('thread_id', sa.TEXT(), nullable=False),
        sa.Column('checkpoint_ns', sa.TEXT(), server_default=sa.text("''::text"), nullable=False),
        sa.Column('checkpoint_id', sa.TEXT(), nullable=False),
        sa.Column('task_id', sa.TEXT(), nullable=False),
        sa.Column('idx', sa.INTEGER(), nullable=False),
        sa.Column('channel', sa.TEXT(), nullable=False),
        sa.Column('type', sa.TEXT(), nullable=True),
        sa.Column('blob', postgresql.BYTEA(), nullable=False),
        sa.Column('task_path', sa.TEXT(), server_default=sa.text("''::text"), nullable=False),
        sa.PrimaryKeyConstraint('thread_id', 'checkpoint_ns', 'checkpoint_id', 'task_id', 'idx', name=op.f('checkpoint_writes_pkey'))
    )
    op.create_index(op.f('checkpoint_writes_thread_id_idx'), 'checkpoint_writes', ['thread_id'], unique=False)


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_index(op.f('checkpoint_writes_thread_id_idx'), table_name='checkpoint_writes')
    op.drop_table('checkpoint_writes')
    op.drop_index(op.f('checkpoints_thread_id_idx'), table_name='checkpoints')
    op.drop_table('checkpoints')
    op.drop_index(op.f('checkpoint_blobs_thread_id_idx'), table_name='checkpoint_blobs')
    op.drop_table('checkpoint_blobs')
    op.drop_table('checkpoint_migrations')
