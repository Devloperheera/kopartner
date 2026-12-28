"""add gender and post_sanity_checked to profiles

Revision ID: b2c3d4e5f6g7
Revises: a1b2c3d4e5f6
Create Date: 2026-05-17 12:00:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = 'b2c3d4e5f6g7'
down_revision: Union[str, None] = 'a1b2c3d4e5f6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('profiles', sa.Column('gender', sa.String(20), nullable=True))
    op.add_column('profiles', sa.Column('post_sanity_checked', sa.Boolean(), nullable=False, server_default='0'))


def downgrade() -> None:
    op.drop_column('profiles', 'gender')
    op.drop_column('profiles', 'post_sanity_checked')
