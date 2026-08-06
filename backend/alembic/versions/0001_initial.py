"""Начальная схема: users, orders, payments, admins, statistics

Revision ID: 0001
Revises:
Create Date: 2026-08-04
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0001"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# Типы создаём один раз вручную: payment_method используется в двух таблицах,
# поэтому колонкам передаём create_type=False.
ENUMS: dict[str, tuple[str, ...]] = {
    "order_status": ("awaiting_payment", "paid", "processing", "completed", "cancelled"),
    "payment_method": ("stars", "crypto"),
    "payment_status": ("pending", "paid", "failed", "expired"),
    "account_status": ("active", "blocked"),
    "admin_role": ("owner", "admin"),
}


def _enum(name: str) -> postgresql.ENUM:
    return postgresql.ENUM(*ENUMS[name], name=name, create_type=False)


MONEY = sa.Numeric(14, 2)


def upgrade() -> None:
    bind = op.get_bind()
    for name, values in ENUMS.items():
        postgresql.ENUM(*values, name=name).create(bind, checkfirst=True)

    op.create_table(
        "users",
        sa.Column("id", sa.BigInteger(), autoincrement=False, nullable=False),
        sa.Column("username", sa.String(64), nullable=True),
        sa.Column("first_name", sa.String(128), nullable=True),
        sa.Column("last_name", sa.String(128), nullable=True),
        sa.Column("photo_url", sa.Text(), nullable=True),
        sa.Column("language_code", sa.String(16), nullable=True),
        sa.Column(
            "is_premium", sa.Boolean(), server_default="false", nullable=False
        ),
        sa.Column(
            "status", _enum("account_status"), server_default="active", nullable=False
        ),
        sa.Column("balance", MONEY, server_default="0", nullable=False),
        sa.Column("total_spent", MONEY, server_default="0", nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "last_seen_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_table(
        "orders",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("order_no", sa.String(24), nullable=False),
        sa.Column("user_id", sa.BigInteger(), nullable=False),
        sa.Column("uc_amount", sa.Integer(), nullable=False),
        sa.Column("price_rub", MONEY, nullable=False),
        sa.Column("pubg_uid", sa.String(32), nullable=False),
        sa.Column("pubg_nickname", sa.String(64), nullable=True),
        sa.Column(
            "status",
            _enum("order_status"),
            server_default="awaiting_payment",
            nullable=False,
        ),
        sa.Column("payment_method", _enum("payment_method"), nullable=True),
        sa.Column("admin_note", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("paid_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_orders_order_no", "orders", ["order_no"], unique=True)
    op.create_index("ix_orders_user_id", "orders", ["user_id"])
    op.create_index("ix_orders_pubg_uid", "orders", ["pubg_uid"])
    op.create_index("ix_orders_status", "orders", ["status"])
    op.create_index("ix_orders_created_at", "orders", ["created_at"])
    op.create_index("ix_orders_user_created", "orders", ["user_id", "created_at"])
    op.create_table(
        "payments",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("order_id", sa.Integer(), nullable=False),
        sa.Column("method", _enum("payment_method"), nullable=False),
        sa.Column(
            "status", _enum("payment_status"), server_default="pending", nullable=False
        ),
        sa.Column("amount", sa.Numeric(18, 8), nullable=False),
        sa.Column("currency", sa.String(16), nullable=False),
        sa.Column("amount_rub", MONEY, nullable=False),
        sa.Column("invoice_url", sa.Text(), nullable=True),
        sa.Column("external_id", sa.String(128), nullable=True),
        sa.Column("payload", sa.String(128), nullable=True),
        sa.Column("raw", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("paid_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["order_id"], ["orders.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_payments_order_id", "payments", ["order_id"])
    op.create_index("ix_payments_status", "payments", ["status"])
    op.create_index("ix_payments_external_id", "payments", ["external_id"])
    op.create_index("ix_payments_payload", "payments", ["payload"])

    op.create_table(
        "admins",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("user_id", sa.BigInteger(), nullable=False),
        sa.Column("role", _enum("admin_role"), server_default="admin", nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id"),
    )
    op.create_table(
        "statistics",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("day", sa.Date(), nullable=False),
        sa.Column("orders_created", sa.Integer(), server_default="0", nullable=False),
        sa.Column("orders_completed", sa.Integer(), server_default="0", nullable=False),
        sa.Column("uc_sold", sa.BigInteger(), server_default="0", nullable=False),
        sa.Column("revenue_rub", MONEY, server_default="0", nullable=False),
        sa.Column("profit_rub", MONEY, server_default="0", nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_statistics_day", "statistics", ["day"], unique=True)


def downgrade() -> None:
    op.drop_table("statistics")
    op.drop_table("admins")
    op.drop_table("payments")
    op.drop_table("orders")
    op.drop_table("users")

    bind = op.get_bind()
    for name in ENUMS:
        postgresql.ENUM(name=name).drop(bind, checkfirst=True)
