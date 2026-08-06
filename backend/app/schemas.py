"""Схемы Pydantic для REST API."""

from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from .models import AccountStatus, AdminRole, BalanceTopUp, OrderStatus, PaymentMethod, PaymentStatus


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class PackageOut(BaseModel):
    uc: int
    price: float
    tier: str
    emoji_id: str
    popular: bool
    best_value: bool
    price_per_uc: float


class CatalogOut(BaseModel):
    currency: str = "RUB"
    packages: list[PackageOut]
    emoji: dict[str, str]


class UserOut(ORMModel):
    id: int
    username: str | None
    first_name: str | None
    last_name: str | None
    photo_url: str | None
    is_premium: bool
    status: AccountStatus
    balance: Decimal
    total_spent: Decimal
    created_at: datetime


class SessionOut(BaseModel):
    user: UserOut
    is_admin: bool
    role: AdminRole | None = None
    channel_url: str
    emoji: dict[str, str]


class AdminUserOut(ORMModel):
    id: int
    username: str | None
    first_name: str | None
    last_name: str | None
    photo_url: str | None
    status: AccountStatus
    balance: Decimal
    created_at: datetime


class BalanceAdjustmentCreate(BaseModel):
    user_id: int = Field(gt=0)
    amount_rub: Decimal = Field(gt=0, le=1_000_000)
    reason: str | None = Field(default=None, max_length=255)

    @field_validator("amount_rub")
    @classmethod
    def _adjustment_precision(cls, v: Decimal) -> Decimal:
        value = Decimal(v).quantize(Decimal("0.01"))
        if value != v:
            raise ValueError("Сумма должна быть указана с точностью до копеек")
        return value


class AdminBalanceAdjustmentOut(ORMModel):
    id: int
    user_id: int
    admin_id: int
    amount_rub: Decimal
    balance_before: Decimal
    balance_after: Decimal
    reason: str | None
    created_at: datetime


class ProfileStats(BaseModel):
    orders_total: int
    orders_completed: int
    orders_active: int
    uc_total: int
    spent_total: Decimal


class BalanceTopUpOut(ORMModel):
    id: int
    method: PaymentMethod
    status: PaymentStatus
    amount: Decimal
    currency: str
    amount_rub: Decimal
    invoice_url: str | None
    created_at: datetime
    paid_at: datetime | None


class TopUpCreate(BaseModel):
    amount_rub: Decimal = Field(ge=100, le=1_000_000)
    method: PaymentMethod

    @field_validator("amount_rub")
    @classmethod
    def _money_precision(cls, v: Decimal) -> Decimal:
        value = Decimal(v).quantize(Decimal("0.01"))
        if value != v:
            raise ValueError("Сумма должна быть указана с точностью до копеек")
        return value


class TopUpInvoiceOut(BaseModel):
    id: int
    method: PaymentMethod
    amount: Decimal
    currency: str
    amount_rub: Decimal
    invoice_url: str | None
    open_with: str


class ProfileOut(BaseModel):
    user: UserOut
    stats: ProfileStats
    is_admin: bool
    role: AdminRole | None = None
    # Прибыль магазина показывается только администраторам.
    shop_profit: Decimal | None = None
    topups: list[BalanceTopUpOut] = []


class PaymentOut(ORMModel):
    id: int
    method: PaymentMethod
    status: PaymentStatus
    amount: Decimal
    currency: str
    amount_rub: Decimal
    invoice_url: str | None
    created_at: datetime
    paid_at: datetime | None


class OrderBuyer(ORMModel):
    """Краткая карточка покупателя — нужна админ-панели в списке заказов."""

    id: int
    username: str | None
    first_name: str | None
    last_name: str | None
    photo_url: str | None


class OrderOut(ORMModel):
    id: int
    order_no: str
    uc_amount: int
    price_rub: Decimal
    pubg_uid: str
    pubg_nickname: str | None
    status: OrderStatus
    payment_method: PaymentMethod | None
    admin_note: str | None = None
    created_at: datetime
    paid_at: datetime | None
    completed_at: datetime | None
    payments: list[PaymentOut] = []
    user: OrderBuyer | None = None


class OrderListOut(BaseModel):
    items: list[OrderOut]
    total: int


class OrderCreate(BaseModel):
    uc: int = Field(gt=0)
    pubg_uid: str = Field(min_length=6, max_length=32)
    pubg_nickname: str | None = Field(default=None, max_length=64)

    @field_validator("pubg_uid")
    @classmethod
    def _digits(cls, v: str) -> str:
        v = v.strip()
        if not v.isdigit():
            raise ValueError("PUBG UID состоит только из цифр")
        return v

    @field_validator("pubg_nickname")
    @classmethod
    def _clean_nick(cls, v: str | None) -> str | None:
        v = (v or "").strip()
        return v or None


class PaymentCreate(BaseModel):
    order_no: str
    method: PaymentMethod


class PaymentInvoiceOut(BaseModel):
    payment_id: int
    method: PaymentMethod
    amount: Decimal
    currency: str
    amount_rub: Decimal
    invoice_url: str | None
    # Для Stars фронтенд открывает ссылку через Telegram.openInvoice.
    open_with: str


class StatusUpdate(BaseModel):
    status: OrderStatus
    note: str | None = Field(default=None, max_length=500)


class DayPoint(BaseModel):
    day: date
    orders: int
    completed: int
    revenue: Decimal
    profit: Decimal
    uc_sold: int


class AdminTotals(BaseModel):
    orders_total: int
    orders_completed: int
    orders_active: int
    orders_cancelled: int
    revenue_rub: Decimal
    profit_rub: Decimal
    balance_rub: Decimal
    uc_sold: int
    users_total: int
    avg_order_rub: Decimal


class AdminStatsOut(BaseModel):
    totals: AdminTotals
    daily: list[DayPoint]
    top_packages: list[dict]
    recent: list[OrderOut]
