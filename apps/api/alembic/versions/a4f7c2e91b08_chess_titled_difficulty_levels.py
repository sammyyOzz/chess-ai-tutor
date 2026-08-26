"""chess titled difficulty levels

Revision ID: a4f7c2e91b08
Revises: 9c4d1e07af35
Create Date: 2026-08-26 10:12:44.301882

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'a4f7c2e91b08'
down_revision: Union[str, Sequence[str], None] = '9c4d1e07af35'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


# The three-rung ladder became six rungs named after chess titles. Existing
# games keep the strength they were played at, landing on the nearest new rung.
UPGRADE_MAP = {
    'beginner': 'novice',
    'intermediate': 'club',
    'advanced': 'grandmaster',
}

DOWNGRADE_MAP = {
    'novice': 'beginner',
    'casual': 'beginner',
    'club': 'intermediate',
    'candidate': 'intermediate',
    'master': 'advanced',
    'grandmaster': 'advanced',
}


def _remap(mapping: dict[str, str], default: str) -> None:
    games = sa.table('games', sa.column('difficulty', sa.String))
    for old, new in mapping.items():
        op.execute(
            games.update().where(games.c.difficulty == op.inline_literal(old)).values(difficulty=new)
        )
    # anything that predates or falls outside both ladders
    op.execute(
        games.update()
        .where(games.c.difficulty.notin_(list(mapping.values())))
        .values(difficulty=default)
    )
    op.alter_column('games', 'difficulty', server_default=default)


def upgrade() -> None:
    """Upgrade schema."""
    _remap(UPGRADE_MAP, 'club')


def downgrade() -> None:
    """Downgrade schema."""
    _remap(DOWNGRADE_MAP, 'intermediate')
