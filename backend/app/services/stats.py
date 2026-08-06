"""Агрегаты продаж: дневные срезы и сводка для админ-панели."""

from __future__ import annotations

from datetime import date, datetime, timedelta
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from ..config import settings
from ..models import Order, OrderStatus, Statistic, User

ACTIVE_STATUSES = (OrderStatus.paid, OrderStatus.processing)


def profit_of(amount: Decimal) -> Decimal:
    """Прибыль магазина с суммы заказа: доля PROFIT_MARGIN от выручки."""
    return (Decimal(amount) * settings.profit_margin).quantize(Decimal("0.01"))


async def _bump(session: AsyncSession, day: date, **deltas: int | Decimal) -> None:
    if not deltas:
        return
    columns = {k: v for k, v in deltas.items()}
    stmt = insert(Statistic).values(day=day, **columns)
    stmt = stmt.on_conflict_do_update(
        index_elements=[Statistic.day],
        set_={
            key: getattr(Statistic, key) + stmt.excluded[key] for key in columns
        },
    )
    await session.execute(stmt)


async def on_order_created(session: AsyncSession, order: Order) -> None:
    await _bump(session, order.created_at.date() if order.created_at else date.today(), orders_created=1)


async def on_order_paid(session: AsyncSession, order: Order) -> None:
    await _bump(
        session,
        date.today(),
        revenue_rub=Decimal(order.price_rub),
        profit_rub=profit_of(order.price_rub),
        uc_sold=order.uc_amount,
    )


async def on_order_completed(session: AsyncSession, order: Order) -> None:
    await _bump(session, date.today(), orders_completed=1)


async def daily_series(session: AsyncSession, days: int = 14) -> list[Statistic]:
    """Непрерывный ряд за последние `days` дней, пропуски заполнены нулями."""
    start = date.today() - timedelta(days=days - 1)
    rows = (
        await session.execute(
            select(Statistic).where(Statistic.day >= start).order_by(Statistic.day)
        )
    ).scalars()
    found = {row.day: row for row in rows}
    series: list[Statistic] = []
    for offset in range(days):
        day = start + timedelta(days=offset)
        series.append(
            found.get(day)
            or Statistic(
                day=day,
                orders_created=0,
                orders_completed=0,
                uc_sold=0,
                revenue_rub=Decimal(0),
                profit_rub=Decimal(0),
            )
        )
    return series


async def admin_totals(session: AsyncSession) -> dict:
    paid = Order.status.in_(
        (OrderStatus.paid, OrderStatus.processing, OrderStatus.completed)
    )

    revenue, uc_sold, paid_count = (
        await session.execute(
            select(
                func.coalesce(func.sum(Order.price_rub), 0),
                func.coalesce(func.sum(Order.uc_amount), 0),
                func.count(Order.id),
            ).where(paid)
        )
    ).one()

    total, completed, active, cancelled = (
        await session.execute(
            select(
                func.count(Order.id),
                func.count(Order.id).filter(Order.status == OrderStatus.completed),
                func.count(Order.id).filter(Order.status.in_(ACTIVE_STATUSES)),
                func.count(Order.id).filter(Order.status == OrderStatus.cancelled),
            )
        )
    ).one()

    users_total = (await session.execute(select(func.count(User.id)))).scalar_one()

    revenue = Decimal(revenue)
    return {
        "orders_total": total,
        "orders_completed": completed,
        "orders_active": active,
        "orders_cancelled": cancelled,
        "revenue_rub": revenue,
        "profit_rub": profit_of(revenue),
        # Баланс — деньги, полученные за оплаченные и не отменённые заказы.
        "balance_rub": revenue,
        "uc_sold": int(uc_sold),
        "users_total": users_total,
        "avg_order_rub": (revenue / paid_count).quantize(Decimal("0.01"))
        if paid_count
        else Decimal(0),
    }


async def top_packages(session: AsyncSession, limit: int = 5) -> list[dict]:
    rows = (
        await session.execute(
            select(
                Order.uc_amount,
                func.count(Order.id).label("count"),
                func.coalesce(func.sum(Order.price_rub), 0).label("revenue"),
            )
            .where(Order.status != OrderStatus.awaiting_payment)
            .group_by(Order.uc_amount)
            .order_by(func.count(Order.id).desc())
            .limit(limit)
        )
    ).all()
    return [
        {"uc": r.uc_amount, "count": r.count, "revenue": float(r.revenue)} for r in rows
    ]


def utcnow() -> datetime:
    from datetime import UTC

    return datetime.now(UTC)
