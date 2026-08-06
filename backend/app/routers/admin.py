"""Админ-панель: статистика, все заказы, смена статуса."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import String, cast, func, or_, select

from ..deps import AdminUser, SessionDep
from ..models import Order, OrderStatus, User
from ..schemas import (
    AdminBalanceAdjustmentOut,
    AdminStatsOut,
    AdminUserOut,
    BalanceAdjustmentCreate,
    AdminTotals,
    DayPoint,
    OrderListOut,
    OrderOut,
    StatusUpdate,
)
from ..services import balance as balance_service, notify, orders as orders_service, stats as stats_service

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/users", response_model=list[AdminUserOut], summary="Поиск пользователей")
async def admin_users(
    session: SessionDep,
    admin: AdminUser,
    search: Annotated[str | None, Query(max_length=64)] = None,
    limit: Annotated[int, Query(ge=1, le=20)] = 8,
) -> list[AdminUserOut]:
    users = await balance_service.search_users(session, search, limit)
    return [AdminUserOut.model_validate(user) for user in users]


@router.post(
    "/balance-adjustments",
    response_model=AdminBalanceAdjustmentOut,
    status_code=status.HTTP_201_CREATED,
    summary="Пополнить баланс пользователя",
)
async def admin_balance_adjustment(
    payload: BalanceAdjustmentCreate,
    session: SessionDep,
    admin: AdminUser,
) -> AdminBalanceAdjustmentOut:
    result = await balance_service.credit_user(
        session,
        user_id=payload.user_id,
        admin_id=admin.id,
        amount_rub=payload.amount_rub,
        reason=payload.reason,
    )
    if result is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Пользователь не найден")
    user, adjustment = result
    orders_service.spawn(notify.notify_balance_adjustment(user, admin, adjustment))
    return AdminBalanceAdjustmentOut.model_validate(adjustment)


@router.get("/stats", response_model=AdminStatsOut, summary="Статистика магазина")
async def admin_stats(
    session: SessionDep,
    admin: AdminUser,
    days: Annotated[int, Query(ge=7, le=90)] = 14,
) -> AdminStatsOut:
    totals = await stats_service.admin_totals(session)
    series = await stats_service.daily_series(session, days)
    recent = (
        (
            await session.execute(
                select(Order).order_by(Order.created_at.desc()).limit(10)
            )
        )
        .unique()
        .scalars()
        .all()
    )
    return AdminStatsOut(
        totals=AdminTotals(**totals),
        daily=[
            DayPoint(
                day=row.day,
                orders=row.orders_created,
                completed=row.orders_completed,
                revenue=row.revenue_rub,
                profit=row.profit_rub,
                uc_sold=row.uc_sold,
            )
            for row in series
        ],
        top_packages=await stats_service.top_packages(session),
        recent=[OrderOut.model_validate(o) for o in recent],
    )


@router.get("/orders", response_model=OrderListOut, summary="Все заказы")
async def admin_orders(
    session: SessionDep,
    admin: AdminUser,
    status_filter: Annotated[OrderStatus | None, Query(alias="status")] = None,
    search: Annotated[str | None, Query(max_length=64)] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> OrderListOut:
    conditions = []
    if status_filter is not None:
        conditions.append(Order.status == status_filter)
    if search:
        needle = f"%{search.strip()}%"
        conditions.append(
            or_(
                Order.order_no.ilike(needle),
                Order.pubg_uid.ilike(needle),
                Order.pubg_nickname.ilike(needle),
                cast(Order.user_id, String).ilike(needle),
                User.username.ilike(needle),
            )
        )

    base = select(Order).join(User, User.id == Order.user_id)
    if conditions:
        base = base.where(*conditions)

    count_stmt = select(func.count(Order.id)).join(User, User.id == Order.user_id)
    if conditions:
        count_stmt = count_stmt.where(*conditions)
    total = (await session.execute(count_stmt)).scalar_one()

    items = (
        (
            await session.execute(
                base.order_by(Order.created_at.desc()).limit(limit).offset(offset)
            )
        )
        .unique()
        .scalars()
        .all()
    )
    return OrderListOut(items=[OrderOut.model_validate(o) for o in items], total=total)


@router.patch(
    "/orders/{order_no}/status",
    response_model=OrderOut,
    summary="Изменить статус заказа",
)
async def change_status(
    order_no: str, payload: StatusUpdate, session: SessionDep, admin: AdminUser
) -> Order:
    order = await orders_service.get_by_no(session, order_no)
    if order is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Заказ не найден")

    actor = f"@{admin.username}" if admin.username else str(admin.id)
    return await orders_service.set_status(
        session, order, payload.status, actor=actor, note=payload.note
    )
