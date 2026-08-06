"""Модели БД: users, orders, payments, balance_topups, balance_adjustments, admins, statistics."""

from __future__ import annotations

import enum
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import (
    BigInteger,
    Boolean,
    Date,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base

MONEY = Numeric(14, 2)


class OrderStatus(str, enum.Enum):
    awaiting_payment = "awaiting_payment"
    paid = "paid"
    processing = "processing"
    completed = "completed"
    cancelled = "cancelled"


class PaymentMethod(str, enum.Enum):
    stars = "stars"
    crypto = "crypto"


class PaymentStatus(str, enum.Enum):
    pending = "pending"
    paid = "paid"
    failed = "failed"
    expired = "expired"


class AccountStatus(str, enum.Enum):
    active = "active"
    blocked = "blocked"


class AdminRole(str, enum.Enum):
    owner = "owner"
    admin = "admin"


def _enum(e: type[enum.Enum], name: str) -> Enum:
    return Enum(e, name=name, values_callable=lambda x: [i.value for i in x])


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=False)
    username: Mapped[str | None] = mapped_column(String(64))
    first_name: Mapped[str | None] = mapped_column(String(128))
    last_name: Mapped[str | None] = mapped_column(String(128))
    photo_url: Mapped[str | None] = mapped_column(Text)
    language_code: Mapped[str | None] = mapped_column(String(16))
    is_premium: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")

    status: Mapped[AccountStatus] = mapped_column(
        _enum(AccountStatus, "account_status"),
        default=AccountStatus.active,
        server_default=AccountStatus.active.value,
    )
    balance: Mapped[Decimal] = mapped_column(MONEY, default=0, server_default="0")
    total_spent: Mapped[Decimal] = mapped_column(MONEY, default=0, server_default="0")

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    last_seen_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    orders: Mapped[list["Order"]] = relationship(back_populates="user", lazy="selectin")
    balance_topups: Mapped[list["BalanceTopUp"]] = relationship(
        back_populates="user", lazy="selectin", cascade="all, delete-orphan"
    )
    admin: Mapped["Admin | None"] = relationship(back_populates="user", lazy="selectin")


class Order(Base):
    __tablename__ = "orders"
    __table_args__ = (Index("ix_orders_user_created", "user_id", "created_at"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    order_no: Mapped[str] = mapped_column(String(24), unique=True, index=True)
    user_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("users.id", ondelete="CASCADE"), index=True
    )

    uc_amount: Mapped[int] = mapped_column(Integer)
    price_rub: Mapped[Decimal] = mapped_column(MONEY)
    pubg_uid: Mapped[str] = mapped_column(String(32), index=True)
    pubg_nickname: Mapped[str | None] = mapped_column(String(64))

    status: Mapped[OrderStatus] = mapped_column(
        _enum(OrderStatus, "order_status"),
        default=OrderStatus.awaiting_payment,
        server_default=OrderStatus.awaiting_payment.value,
        index=True,
    )
    payment_method: Mapped[PaymentMethod | None] = mapped_column(
        _enum(PaymentMethod, "payment_method")
    )
    admin_note: Mapped[str | None] = mapped_column(Text)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), index=True
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    user: Mapped[User] = relationship(back_populates="orders", lazy="joined")
    payments: Mapped[list["Payment"]] = relationship(
        back_populates="order", lazy="selectin", cascade="all, delete-orphan"
    )


class Payment(Base):
    __tablename__ = "payments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    order_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("orders.id", ondelete="CASCADE"), index=True
    )
    method: Mapped[PaymentMethod] = mapped_column(_enum(PaymentMethod, "payment_method"))
    status: Mapped[PaymentStatus] = mapped_column(
        _enum(PaymentStatus, "payment_status"),
        default=PaymentStatus.pending,
        server_default=PaymentStatus.pending.value,
        index=True,
    )

    # Сумма в валюте провайдера (XTR для Stars, USDT и т.п. для CryptoBot).
    amount: Mapped[Decimal] = mapped_column(Numeric(18, 8))
    currency: Mapped[str] = mapped_column(String(16))
    amount_rub: Mapped[Decimal] = mapped_column(MONEY)

    invoice_url: Mapped[str | None] = mapped_column(Text)
    external_id: Mapped[str | None] = mapped_column(String(128), index=True)
    payload: Mapped[str | None] = mapped_column(String(128), index=True)
    raw: Mapped[dict | None] = mapped_column(JSONB)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    order: Mapped[Order] = relationship(back_populates="payments", lazy="joined")


class BalanceTopUp(Base):
    __tablename__ = "balance_topups"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    method: Mapped[PaymentMethod] = mapped_column(_enum(PaymentMethod, "payment_method"))
    status: Mapped[PaymentStatus] = mapped_column(
        _enum(PaymentStatus, "payment_status"),
        default=PaymentStatus.pending,
        server_default=PaymentStatus.pending.value,
        index=True,
    )
    amount: Mapped[Decimal] = mapped_column(Numeric(18, 8))
    currency: Mapped[str] = mapped_column(String(16))
    amount_rub: Mapped[Decimal] = mapped_column(MONEY)
    invoice_url: Mapped[str | None] = mapped_column(Text)
    external_id: Mapped[str | None] = mapped_column(String(128), index=True)
    payload: Mapped[str | None] = mapped_column(String(128), index=True)
    raw: Mapped[dict | None] = mapped_column(JSONB)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    user: Mapped[User] = relationship(back_populates="balance_topups", lazy="joined")


class BalanceAdjustment(Base):
    """Аудит ручных зачислений, выполненных администратором."""

    __tablename__ = "balance_adjustments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    admin_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("users.id"), index=True)
    amount_rub: Mapped[Decimal] = mapped_column(MONEY)
    balance_before: Mapped[Decimal] = mapped_column(MONEY)
    balance_after: Mapped[Decimal] = mapped_column(MONEY)
    reason: Mapped[str | None] = mapped_column(String(255))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class Admin(Base):
    __tablename__ = "admins"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("users.id", ondelete="CASCADE"), unique=True
    )
    role: Mapped[AdminRole] = mapped_column(
        _enum(AdminRole, "admin_role"),
        default=AdminRole.admin,
        server_default=AdminRole.admin.value,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )

    user: Mapped[User] = relationship(back_populates="admin", lazy="joined")


class Statistic(Base):
    """Дневной срез продаж — источник графиков в админ-панели."""

    __tablename__ = "statistics"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    day: Mapped[date] = mapped_column(Date, unique=True, index=True)
    orders_created: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    orders_completed: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    uc_sold: Mapped[int] = mapped_column(BigInteger, default=0, server_default="0")
    revenue_rub: Mapped[Decimal] = mapped_column(MONEY, default=0, server_default="0")
    profit_rub: Mapped[Decimal] = mapped_column(MONEY, default=0, server_default="0")
