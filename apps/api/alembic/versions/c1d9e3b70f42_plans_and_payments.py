"""plans and payments

Revision ID: c1d9e3b70f42
Revises: a4f7c2e91b08
Create Date: 2026-08-27 10:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'c1d9e3b70f42'
down_revision: Union[str, Sequence[str], None] = 'a4f7c2e91b08'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    plan = sa.Enum('free', 'pro', name='plan')
    plan_interval = sa.Enum('monthly', 'quarterly', name='planinterval')
    plan.create(op.get_bind(), checkfirst=True)
    plan_interval.create(op.get_bind(), checkfirst=True)

    # Existing accounts are free accounts.
    op.add_column('users', sa.Column('plan', plan, nullable=False, server_default='free'))
    op.add_column('users', sa.Column('plan_interval', plan_interval, nullable=True))
    op.add_column('users', sa.Column('plan_expires_at', sa.DateTime(), nullable=True))
    op.add_column('users', sa.Column('plan_cancelled_at', sa.DateTime(), nullable=True))
    op.add_column('users', sa.Column('paystack_customer_code', sa.String(), nullable=True))
    op.add_column('users', sa.Column('paystack_subscription_code', sa.String(), nullable=True))
    op.add_column('users', sa.Column('paystack_email_token', sa.String(), nullable=True))
    op.create_index(op.f('ix_users_paystack_customer_code'), 'users', ['paystack_customer_code'])
    op.create_index(op.f('ix_users_paystack_subscription_code'), 'users', ['paystack_subscription_code'])

    op.create_table(
        'payments',
        sa.Column('id', sa.UUID(as_uuid=True), nullable=False),
        sa.Column('user_id', sa.UUID(as_uuid=True), nullable=False),
        sa.Column('reference', sa.String(), nullable=False),
        sa.Column('amount', sa.Integer(), nullable=False),
        sa.Column('currency', sa.String(), nullable=False),
        sa.Column('interval', sa.String(), nullable=True),
        sa.Column('status', sa.String(), nullable=False),
        sa.Column('raw_event', sa.JSON(), nullable=True),
        sa.Column('created_at', sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(['user_id'], ['users.id']),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_payments_user_id'), 'payments', ['user_id'])
    # Unique: this is what makes a replayed Paystack webhook a no-op rather
    # than a second month of pro.
    op.create_index(op.f('ix_payments_reference'), 'payments', ['reference'], unique=True)


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_index(op.f('ix_payments_reference'), table_name='payments')
    op.drop_index(op.f('ix_payments_user_id'), table_name='payments')
    op.drop_table('payments')

    op.drop_index(op.f('ix_users_paystack_subscription_code'), table_name='users')
    op.drop_index(op.f('ix_users_paystack_customer_code'), table_name='users')
    op.drop_column('users', 'paystack_email_token')
    op.drop_column('users', 'paystack_subscription_code')
    op.drop_column('users', 'paystack_customer_code')
    op.drop_column('users', 'plan_cancelled_at')
    op.drop_column('users', 'plan_expires_at')
    op.drop_column('users', 'plan_interval')
    op.drop_column('users', 'plan')

    # Autogenerate never emits these, and leaving them behind is what made the
    # first migration impossible to re-run.
    sa.Enum(name='planinterval').drop(op.get_bind(), checkfirst=True)
    sa.Enum(name='plan').drop(op.get_bind(), checkfirst=True)
